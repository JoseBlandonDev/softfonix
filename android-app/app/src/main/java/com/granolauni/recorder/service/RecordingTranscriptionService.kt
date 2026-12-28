package com.granolauni.recorder.service

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import com.granolauni.recorder.MainActivity
import com.granolauni.recorder.audio.WavFileWriter
import com.granolauni.recorder.model.AnchorNote
import com.granolauni.recorder.model.AnchorType
import com.granolauni.recorder.model.RecorderStatus
import com.granolauni.recorder.model.RecorderUiState
import com.granolauni.recorder.model.ScheduleMatcher
import com.granolauni.recorder.model.UniversitySubjects
import com.granolauni.recorder.model.formatElapsedTimestamp
import com.granolauni.recorder.network.ApiSyncClient
import com.granolauni.recorder.whisper.SileroVadChunker
import com.granolauni.recorder.whisper.VadAudioChunk
import com.granolauni.recorder.whisper.WhisperCppEngine
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.io.File
import java.util.concurrent.atomic.AtomicInteger

/**
 * Foreground Service optimizado para clases de 1:30–1:40 h en Xiaomi Redmi Note 12.
 *
 * Responsabilidades:
 * 1. Captura audio PCM 16 kHz · mono · 16-bit y lo escribe en streaming a:
 *    `Documentos/Clases/[Materia]/YYYY-MM-DD.wav` (listo para Autosync a Google Drive).
 * 2. Segmenta el audio en bloques de 10–15 s usando SileroVadChunker y los envía a una
 *    cola en segundo plano consumida por `WhisperCppEngine` (`ggml-base-q5_1.bin`, `es`, `n_threads=4`).
 * 3. Permite guardar notas ancla en vivo con timestamp `[MM:SS]` exacto.
 * 4. Al pulsar Detener: drena la cola de Whisper, guarda el `.txt` local y llama a `ApiSyncClient`.
 */
class RecordingTranscriptionService : Service() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var recordingJob: Job? = null
    private var whisperWorkerJob: Job? = null
    private var timerJob: Job? = null

    private var wakeLock: PowerManager.WakeLock? = null
    private var wavWriter: WavFileWriter? = null
    private var audioRecord: AudioRecord? = null
    private val whisperEngine = WhisperCppEngine(modelFileName = "ggml-base-q5_1.bin")
    private val chunkChannel = Channel<VadAudioChunk>(capacity = Channel.UNLIMITED)
    private val queuedCount = AtomicInteger(0)
    private val transcriptLines = mutableListOf<String>()

    private var startElapsedRealtimeMs: Long = 0L
    private var activeSubjectId: String = UniversitySubjects.all.first().id
    private var driveUrlSnapshot: String = ""

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_START -> {
                val subjectId = intent.getStringExtra(EXTRA_SUBJECT_ID)
                    ?: ScheduleMatcher.pickSubjectForNow()?.id
                    ?: UniversitySubjects.all.first().id
                val driveUrl = intent.getStringExtra(EXTRA_DRIVE_URL).orEmpty()
                startLectureRecording(subjectId, driveUrl)
            }
            ACTION_STOP -> stopAndSyncLecture()
        }
        return START_NOT_STICKY
    }

    @SuppressLint("MissingPermission")
    private fun startLectureRecording(subjectId: String, driveUrl: String) {
        if (_uiState.value.isRecording) return

        activeSubjectId = subjectId
        driveUrlSnapshot = driveUrl
        transcriptLines.clear()
        queuedCount.set(0)

        val subject = UniversitySubjects.byId(subjectId)
        val wavFile = WavFileWriter.resolveLectureWavFile(this, subject.folderName)
        wavWriter = WavFileWriter(wavFile).apply { open() }

        acquirePartialWakeLock()
        startForeground(NOTIFICATION_ID, buildNotification("Grabando ${subject.codigo} · 00:00"))

        startElapsedRealtimeMs = SystemClock.elapsedRealtime()
        _uiState.update {
            it.copy(
                status = RecorderStatus.RECORDING,
                isRecording = true,
                selectedSubjectId = subjectId,
                elapsedSeconds = 0L,
                pendingWhisperChunks = 0,
                transcribedSegmentsCount = 0,
                lastWavPath = wavFile.absolutePath,
                lastTranscriptPreview = "",
                anchors = emptyList(),
                statusDetail = "Guardando .wav en ${wavFile.parentFile?.name}/${wavFile.name}"
            )
        }

        // Inicializar whisper.cpp en hilo background
        whisperEngine.initialize(applicationContext)
        startWhisperWorker()

        // Reloj de UI y notificación persistente
        timerJob = serviceScope.launch {
            while (_uiState.value.isRecording) {
                val sec = (SystemClock.elapsedRealtime() - startElapsedRealtimeMs) / 1000L
                _uiState.update { state ->
                    state.copy(
                        elapsedSeconds = sec,
                        pendingWhisperChunks = queuedCount.get()
                    )
                }
                updateNotification("Grabando ${subject.codigo} · ${formatElapsedTimestamp(sec)}")
                delay(1000L)
            }
        }

        // Loop AudioRecord PCM 16 kHz mono
        recordingJob = serviceScope.launch {
            val sampleRate = 16_000
            val minBuffer = AudioRecord.getMinBufferSize(
                sampleRate,
                AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT
            ).coerceAtLeast(sampleRate / 2)

            val recorder = AudioRecord(
                MediaRecorder.AudioSource.VOICE_RECOGNITION,
                sampleRate,
                AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT,
                minBuffer * 2
            )
            audioRecord = recorder

            val readBuffer = ShortArray(1600) // ~100 ms por lectura
            val vadChunker = SileroVadChunker(
                sampleRate = sampleRate,
                minChunkSeconds = 10,
                maxChunkSeconds = 15
            )

            try {
                recorder.startRecording()
                while (_uiState.value.isRecording) {
                    val read = recorder.read(readBuffer, 0, readBuffer.size)
                    if (read > 0) {
                        wavWriter?.writePcm16(readBuffer, read)
                        val elapsed = (SystemClock.elapsedRealtime() - startElapsedRealtimeMs) / 1000L
                        val readyChunk = vadChunker.push(readBuffer, read, elapsed)
                        if (readyChunk != null) {
                            queuedCount.incrementAndGet()
                            chunkChannel.trySend(readyChunk)
                        }
                    }
                }
                // Enviar el último segmento residual de voz
                vadChunker.flushRemaining()?.let { tail ->
                    queuedCount.incrementAndGet()
                    chunkChannel.trySend(tail)
                }
            } finally {
                runCatching { recorder.stop() }
                runCatching { recorder.release() }
                audioRecord = null
                wavWriter?.close()
            }
        }
    }

    private fun startWhisperWorker() {
        whisperWorkerJob = serviceScope.launch {
            for (chunk in chunkChannel) {
                val text = whisperEngine.transcribe(
                    samples = chunk.samples,
                    language = "es",
                    nThreads = 4
                )
                if (text.isNotBlank()) {
                    val line = "[${formatElapsedTimestamp(chunk.startSeconds)}] $text"
                    synchronized(transcriptLines) {
                        transcriptLines.add(line)
                    }
                    _uiState.update { state ->
                        state.copy(
                            transcribedSegmentsCount = transcriptLines.size,
                            lastTranscriptPreview = line
                        )
                    }
                }
                val remaining = queuedCount.decrementAndGet().coerceAtLeast(0)
                _uiState.update { it.copy(pendingWhisperChunks = remaining) }
            }
        }
    }

    private fun stopAndSyncLecture() {
        if (!_uiState.value.isRecording) return

        val elapsedSec = ((SystemClock.elapsedRealtime() - startElapsedRealtimeMs) / 1000L)
            .coerceAtLeast(1L)
        val durationMinutes = ((elapsedSec + 59L) / 60L).toInt().coerceAtLeast(1)
        val anchorsSnapshot = _uiState.value.anchors
        val wavFile = _uiState.value.lastWavPath?.let { File(it) }

        _uiState.update {
            it.copy(
                isRecording = false,
                status = if (queuedCount.get() > 0) RecorderStatus.WHISPER_QUEUE else RecorderStatus.SYNCING,
                statusDetail = "Finalizando transcripción local en cola..."
            )
        }
        updateNotification("Procesando transcripción local...")

        serviceScope.launch {
            timerJob?.cancel()
            recordingJob?.join()

            // Drenar bloques pendientes en Whisper antes de enviar
            chunkChannel.close()
            whisperWorkerJob?.join()

            val fullTranscript = synchronized(transcriptLines) {
                transcriptLines.joinToString("\n")
            }

            // Guardar .txt local junto al archivo .wav
            wavFile?.let { wf ->
                val txtFile = File(wf.parentFile, wf.nameWithoutExtension + ".txt")
                runCatching { txtFile.writeText(fullTranscript) }
            }

            _uiState.update {
                it.copy(
                    status = RecorderStatus.SYNCING,
                    pendingWhisperChunks = 0,
                    statusDetail = "Enviando .txt + ${anchorsSnapshot.size} ancla(s) a /api/clases/ingest..."
                )
            }
            updateNotification("Sincronizando con AulaGranola...")

            val syncClient = ApiSyncClient(applicationContext)
            val result = syncClient.ingestClass(
                materiaId = activeSubjectId,
                duracionMinutos = durationMinutes,
                transcripcionRaw = fullTranscript,
                notasAncla = anchorsSnapshot,
                driveAudioUrl = driveUrlSnapshot.ifBlank { null },
                backupDir = wavFile?.parentFile
            )

            _uiState.update {
                it.copy(
                    status = if (result.ok) RecorderStatus.SYNCED else RecorderStatus.ERROR,
                    statusDetail = result.message
                )
            }

            releaseWakeLock()
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
        }
    }

    override fun onDestroy() {
        whisperEngine.release()
        releaseWakeLock()
        serviceScope.cancel()
        super.onDestroy()
    }

    private fun acquirePartialWakeLock() {
        val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "AulaGranola::LectureRecording").apply {
            // Máximo 2.5 h como seguridad ante clases extendidas
            acquire(150 * 60 * 1000L)
        }
    }

    private fun releaseWakeLock() {
        runCatching {
            if (wakeLock?.isHeld == true) wakeLock?.release()
        }
        wakeLock = null
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Grabación de Clases",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Mantiene activa la captura de audio PCM y transcripción local."
            }
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
    }

    private fun buildNotification(contentText: String): Notification {
        val openIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("AulaGranola · Captura local")
            .setContentText(contentText)
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setOngoing(true)
            .setContentIntent(openIntent)
            .build()
    }

    private fun updateNotification(contentText: String) {
        val nm = getSystemService(NotificationManager::class.java)
        nm.notify(NOTIFICATION_ID, buildNotification(contentText))
    }

    companion object {
        const val ACTION_START = "com.granolauni.recorder.ACTION_START"
        const val ACTION_STOP = "com.granolauni.recorder.ACTION_STOP"
        const val EXTRA_SUBJECT_ID = "extra_subject_id"
        const val EXTRA_DRIVE_URL = "extra_drive_url"

        private const val CHANNEL_ID = "aula_granola_recording_channel"
        private const val NOTIFICATION_ID = 1001

        private val _uiState = MutableStateFlow(
            run {
                val auto = ScheduleMatcher.pickSubjectForNow()
                RecorderUiState(
                    selectedSubjectId = auto?.id ?: UniversitySubjects.all.first().id,
                    autoSelectedSubjectId = auto?.id,
                    statusDetail = auto?.let {
                        "Preseleccionada por horario: ${it.codigo} — ${it.nombre}"
                    } ?: "Selecciona una materia para comenzar"
                )
            }
        )
        val uiState: StateFlow<RecorderUiState> = _uiState.asStateFlow()

        fun selectSubject(subjectId: String) {
            if (_uiState.value.isRecording) return
            _uiState.update { it.copy(selectedSubjectId = subjectId) }
        }

        fun updateDriveUrl(url: String) {
            _uiState.update { it.copy(driveAudioUrl = url) }
        }

        fun addAnchor(tipo: AnchorType, texto: String) {
            val clean = texto.trim().ifBlank {
                if (tipo == AnchorType.IMPORTANTE) "Punto clave marcado en vivo"
                else if (tipo == AnchorType.DUDA) "Duda marcada para revisar en el resumen"
                else "Nota rápida en vivo"
            }
            val ts = formatElapsedTimestamp(_uiState.value.elapsedSeconds)
            val anchor = AnchorNote(timestamp = ts, tipo = tipo, texto = clean)
            _uiState.update { state ->
                state.copy(
                    anchors = listOf(anchor) + state.anchors,
                    statusDetail = "Ancla guardada en [$ts]: ${anchor.tipo.label}"
                )
            }
        }
    }
}
