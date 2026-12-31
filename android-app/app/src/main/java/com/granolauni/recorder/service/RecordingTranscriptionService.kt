package com.granolauni.recorder.service

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.os.SystemClock
import android.util.Log
import androidx.core.app.NotificationCompat
import com.granolauni.recorder.MainActivity
import com.granolauni.recorder.audio.WavFileWriter
import com.granolauni.recorder.data.LocalStudyRepository
import com.granolauni.recorder.model.AnchorNote
import com.granolauni.recorder.model.AnchorType
import com.granolauni.recorder.model.RecorderStatus
import com.granolauni.recorder.model.RecorderUiState
import com.granolauni.recorder.model.ScheduleMatcher
import com.granolauni.recorder.model.SubjectItem
import com.granolauni.recorder.model.TranscriptSegment
import com.granolauni.recorder.model.UniversitySubjects
import com.granolauni.recorder.model.formatElapsedTimestamp
import com.granolauni.recorder.network.ApiSyncClient
import com.granolauni.recorder.whisper.ModelDownloadManager
import com.granolauni.recorder.whisper.OnnxSileroVad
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
 * Foreground Service local-first para Xiaomi Redmi Note 14:
 * - Captura audio PCM 16 kHz mono y lo escribe de forma segura a `.wav` (flush cada 5 s).
 * - Transcribe en tiempo real por frases con Silero VAD ONNX (pre-roll 320 ms) + whisper.cpp ARMv8.2.
 * - Guarda cada segmento transcrito inmediatamente en el archivo `.txt` en disco (`flush` + `fd.sync()`).
 * - Sincroniza con API Web únicamente si el usuario activó la opción en Ajustes (OFF por defecto).
 */
class RecordingTranscriptionService : Service() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var recordingJob: Job? = null
    private var whisperWorkerJob: Job? = null
    private var timerJob: Job? = null

    private var wakeLock: PowerManager.WakeLock? = null
    private var wavWriter: WavFileWriter? = null
    private var audioRecord: AudioRecord? = null
    private val whisperEngine = WhisperCppEngine()
    private var chunkChannel: Channel<VadAudioChunk> = Channel(capacity = Channel.UNLIMITED)
    private val queuedCount = AtomicInteger(0)
    private val transcriptLines = mutableListOf<String>()

    private var startElapsedRealtimeMs: Long = 0L
    private var activeSubject: SubjectItem = SubjectItem.FREE_SESSION
    private var activeSessionId: String? = null
    private var activeTxtFile: File? = null
    private var driveUrlSnapshot: String = ""

    override fun onCreate() {
        super.onCreate()
        ModelDownloadManager.purgeLegacyTinyModel(applicationContext)
        LocalStudyRepository.loadSubjects(applicationContext)
        createNotificationChannel()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_START -> {
                LocalStudyRepository.loadSubjects(applicationContext)
                val subjectId = intent.getStringExtra(EXTRA_SUBJECT_ID)
                    ?: ScheduleMatcher.pickSubjectForNow(UniversitySubjects.current())?.id
                    ?: SubjectItem.FREE_SESSION.id
                val driveUrl = intent.getStringExtra(EXTRA_DRIVE_URL)
                    ?: ApiSyncClient.loadDriveUrl(applicationContext)
                startLectureRecording(subjectId, driveUrl)
            }
            ACTION_STOP -> stopAndSaveLecture()
        }
        return START_NOT_STICKY
    }

    @SuppressLint("MissingPermission")
    private fun startLectureRecording(subjectId: String, driveUrl: String) {
        if (_uiState.value.isRecording) return

        ModelDownloadManager.purgeLegacyTinyModel(applicationContext)
        val subject = UniversitySubjects.byId(subjectId)
        activeSubject = subject
        driveUrlSnapshot = driveUrl
        transcriptLines.clear()
        queuedCount.set(0)
        chunkChannel = Channel(capacity = Channel.UNLIMITED)

        val wavFile = WavFileWriter.resolveLectureWavFile(this, subject.folderName)
        val txtFile = File(wavFile.parentFile, "${wavFile.nameWithoutExtension}.txt")
        val anchorsFile = File(wavFile.parentFile, "${wavFile.nameWithoutExtension}.anchors.json")
        activeTxtFile = txtFile
        activeAnchorsFile = anchorsFile

        wavWriter = WavFileWriter(wavFile).apply { open() }
        val session = LocalStudyRepository.createSessionOnStart(
            context = applicationContext,
            subject = subject,
            wavFile = wavFile,
            txtFile = txtFile,
            anchorsFile = anchorsFile
        )
        activeSessionId = session.id

        acquirePartialWakeLock()
        val notification = buildNotification("Grabando ${subject.codigo} · 00:00")
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }

        startElapsedRealtimeMs = SystemClock.elapsedRealtime()
        _uiState.update {
            it.copy(
                status = RecorderStatus.RECORDING,
                isRecording = true,
                selectedSubjectId = subject.id,
                elapsedSeconds = 0L,
                pendingWhisperChunks = 0,
                transcribedSegmentsCount = 0,
                transcriptSegments = emptyList(),
                micLevel = 0f,
                isSpeechDetected = false,
                isTranscribingChunk = false,
                activeSessionId = session.id,
                lastWavPath = wavFile.absolutePath,
                lastTxtPath = txtFile.absolutePath,
                lastTranscriptPreview = "",
                anchors = emptyList(),
                statusDetail = "Cargando motor de transcripción en vivo..."
            )
        }

        startWhisperWorker()

        timerJob = serviceScope.launch {
            var ticks = 0
            while (_uiState.value.isRecording) {
                val sec = (SystemClock.elapsedRealtime() - startElapsedRealtimeMs) / 1000L
                _uiState.update { state ->
                    state.copy(
                        elapsedSeconds = sec,
                        pendingWhisperChunks = queuedCount.get()
                    )
                }
                if (ticks > 0 && ticks % 5 == 0) {
                    wavWriter?.flushHeader()
                    activeSessionId?.let { sid ->
                        LocalStudyRepository.updateSessionProgress(
                            context = applicationContext,
                            sessionId = sid,
                            durationSeconds = sec,
                            segmentsCount = synchronized(transcriptLines) { transcriptLines.size }
                        )
                    }
                }
                updateNotification(
                    "Grabando ${subject.codigo} · ${formatElapsedTimestamp(sec)} · ${
                        synchronized(transcriptLines) { transcriptLines.size }
                    } bloques"
                )
                ticks++
                delay(1000L)
            }
        }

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

            val vadDetector = OnnxSileroVad.createOrFallback(applicationContext)
            if (vadDetector is OnnxSileroVad) {
                vadDetector.resetState()
            }
            val vadChunker = SileroVadChunker(
                sampleRate = sampleRate,
                vad = vadDetector
            )
            val readBuffer = ShortArray(512) // 32 ms @ 16 kHz (ventana exacta de Silero VAD)
            var lastMeterUpdateMs = 0L

            try {
                recorder.startRecording()
                while (_uiState.value.isRecording) {
                    val read = recorder.read(readBuffer, 0, readBuffer.size)
                    if (read > 0) {
                        wavWriter?.writePcm16(readBuffer, read)
                        val elapsedMs = (SystemClock.elapsedRealtime() - startElapsedRealtimeMs).coerceAtLeast(0L)
                        val readyChunk = vadChunker.push(readBuffer, read, elapsedMs)
                        if (readyChunk != null) {
                            queuedCount.incrementAndGet()
                            chunkChannel.trySend(readyChunk)
                        }

                        if (elapsedMs - lastMeterUpdateMs >= 96L) {
                            lastMeterUpdateMs = elapsedMs
                            _uiState.update { state ->
                                state.copy(
                                    micLevel = vadChunker.lastRmsLevel,
                                    isSpeechDetected = vadChunker.lastIsSpeech
                                )
                            }
                        }
                    }
                }
                vadChunker.flushRemaining()?.let { tail ->
                    queuedCount.incrementAndGet()
                    chunkChannel.trySend(tail)
                }
            } finally {
                runCatching { recorder.stop() }
                runCatching { recorder.release() }
                runCatching { (vadDetector as? AutoCloseable)?.close() }
                audioRecord = null
                wavWriter?.close()
                wavWriter = null
                _uiState.update { it.copy(micLevel = 0f, isSpeechDetected = false) }
            }
        }
    }

    private fun startWhisperWorker() {
        whisperWorkerJob = serviceScope.launch {
            val engineReady = whisperEngine.initialize(applicationContext)
            Log.i(
                TAG,
                "Whisper initialize: ready=$engineReady native=${whisperEngine.isNativeCompiled} model=${whisperEngine.loadedModelLabel}"
            )
            if (!engineReady) {
                _uiState.update {
                    it.copy(
                        statusDetail = "Solo audio .wav: descarga el modelo Whisper en la app para transcribir en vivo."
                    )
                }
            } else {
                _uiState.update {
                    it.copy(
                        statusDetail = "Escuchando en vivo · ${whisperEngine.loadedModelLabel ?: "Whisper Español"}"
                    )
                }
            }

            for (chunk in chunkChannel) {
                _uiState.update { it.copy(isTranscribingChunk = true) }
                val t0 = SystemClock.elapsedRealtime()
                val text = whisperEngine.transcribe(
                    samples = chunk.samples,
                    language = "es",
                    nThreads = 4
                )
                val dt = SystemClock.elapsedRealtime() - t0
                Log.i(
                    TAG,
                    "Chunk start=${chunk.startSeconds}s samples=${chunk.samples.size} ms=$dt chars=${text.length}"
                )

                if (text.isNotBlank()) {
                    val ts = formatElapsedTimestamp(chunk.startSeconds)
                    val line = "[$ts] $text"
                    val segment = TranscriptSegment(
                        timestamp = ts,
                        seconds = chunk.startSeconds,
                        text = text
                    )
                    val totalSegments = synchronized(transcriptLines) {
                        transcriptLines.add(line)
                        transcriptLines.size
                    }

                    activeTxtFile?.let { file ->
                        LocalStudyRepository.appendTranscriptLine(file, line)
                    }
                    activeSessionId?.let { sid ->
                        val sec = ((SystemClock.elapsedRealtime() - startElapsedRealtimeMs) / 1000L)
                            .coerceAtLeast(1L)
                        LocalStudyRepository.updateSessionProgress(
                            context = applicationContext,
                            sessionId = sid,
                            durationSeconds = sec,
                            segmentsCount = totalSegments
                        )
                    }

                    _uiState.update { state ->
                        state.copy(
                            transcribedSegmentsCount = totalSegments,
                            transcriptSegments = state.transcriptSegments + segment,
                            lastTranscriptPreview = line,
                            statusDetail = "Guardado en vivo · $totalSegments bloque(s) (${dt} ms)"
                        )
                    }
                }

                val remaining = queuedCount.decrementAndGet().coerceAtLeast(0)
                _uiState.update {
                    it.copy(
                        pendingWhisperChunks = remaining,
                        isTranscribingChunk = remaining > 0
                    )
                }
            }
        }
    }

    private fun stopAndSaveLecture() {
        if (!_uiState.value.isRecording) return

        val elapsedSec = ((SystemClock.elapsedRealtime() - startElapsedRealtimeMs) / 1000L)
            .coerceAtLeast(1L)
        val durationMinutes = ((elapsedSec + 59L) / 60L).toInt().coerceAtLeast(1)
        val anchorsSnapshot = _uiState.value.anchors
        val txtFile = activeTxtFile
        val anchorsFile = activeAnchorsFile
        val wavFile = _uiState.value.lastWavPath?.let { File(it) }
        val sessionId = activeSessionId
        val subjectSnapshot = activeSubject

        _uiState.update {
            it.copy(
                isRecording = false,
                status = if (queuedCount.get() > 0) RecorderStatus.WHISPER_QUEUE else RecorderStatus.SAVED_LOCAL,
                statusDetail = "Finalizando últimos bloques de transcripción..."
            )
        }
        updateNotification("Guardando transcripción completa...")

        serviceScope.launch {
            timerJob?.cancel()
            recordingJob?.join()

            chunkChannel.close()
            whisperWorkerJob?.join()

            val fullTranscript = synchronized(transcriptLines) {
                transcriptLines.joinToString("\n")
            }
            val segmentsCount = synchronized(transcriptLines) { transcriptLines.size }

            if (anchorsFile != null && anchorsSnapshot.isNotEmpty()) {
                LocalStudyRepository.saveAnchorsFile(anchorsFile, anchorsSnapshot)
            }

            if (txtFile != null && !txtFile.exists()) {
                runCatching { txtFile.writeText(fullTranscript, Charsets.UTF_8) }
            }

            if (sessionId != null) {
                LocalStudyRepository.updateSessionProgress(
                    context = applicationContext,
                    sessionId = sessionId,
                    durationSeconds = elapsedSec,
                    segmentsCount = segmentsCount
                )
            }

            val autoSync = LocalStudyRepository.isAutoApiSyncEnabled(applicationContext)
            if (!autoSync) {
                _uiState.update {
                    it.copy(
                        status = RecorderStatus.SAVED_LOCAL,
                        pendingWhisperChunks = 0,
                        isTranscribingChunk = false,
                        statusDetail = "Guardada en el celular ($segmentsCount bloques · ${txtFile?.name ?: "transcripción"})"
                    )
                }
            } else {
                _uiState.update {
                    it.copy(
                        status = RecorderStatus.SYNCING,
                        pendingWhisperChunks = 0,
                        isTranscribingChunk = false,
                        statusDetail = "Enviando grabación a la API configurada..."
                    )
                }
                updateNotification("Sincronizando con API Web...")

                val colorStr = String.format("#%06X", 0xFFFFFF and subjectSnapshot.colorHex.toInt())
                val syncClient = ApiSyncClient(applicationContext)
                val result = syncClient.ingestClass(
                    materiaId = subjectSnapshot.id,
                    materiaCodigo = subjectSnapshot.codigo,
                    materiaNombre = subjectSnapshot.nombre,
                    materiaColorHex = colorStr,
                    duracionMinutos = durationMinutes,
                    transcripcionRaw = fullTranscript,
                    notasAncla = anchorsSnapshot,
                    driveAudioUrl = driveUrlSnapshot.ifBlank { null },
                    backupDir = wavFile?.parentFile
                )

                if (result.ok && sessionId != null) {
                    LocalStudyRepository.updateSessionProgress(
                        context = applicationContext,
                        sessionId = sessionId,
                        durationSeconds = elapsedSec,
                        segmentsCount = segmentsCount,
                        syncedToApi = true
                    )
                }

                _uiState.update {
                    it.copy(
                        status = if (result.ok) RecorderStatus.SYNCED else RecorderStatus.SAVED_LOCAL,
                        statusDetail = if (result.ok) {
                            result.message
                        } else {
                            "Guardada en el celular. (API: ${result.message})"
                        }
                    )
                }
            }

            activeAnchorsFile = null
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
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Softfonix::LectureRecording").apply {
            acquire(180 * 60 * 1000L)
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
                description = "Mantiene activa la captura de audio y transcripción local en tiempo real."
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
            .setContentTitle("Softfonix · Transcripción local")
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
        private const val TAG = "SoftfonixService"
        const val ACTION_START = "com.granolauni.recorder.ACTION_START"
        const val ACTION_STOP = "com.granolauni.recorder.ACTION_STOP"
        const val EXTRA_SUBJECT_ID = "extra_subject_id"
        const val EXTRA_DRIVE_URL = "extra_drive_url"

        private const val CHANNEL_ID = "softfonix_recording_channel"
        private const val NOTIFICATION_ID = 1001

        @Volatile
        private var activeAnchorsFile: File? = null

        private val _uiState = MutableStateFlow(RecorderUiState())
        val uiState: StateFlow<RecorderUiState> = _uiState.asStateFlow()

        fun selectSubject(subjectId: String) {
            if (_uiState.value.isRecording) return
            _uiState.update { it.copy(selectedSubjectId = subjectId) }
        }

        fun updateDriveUrl(url: String) {
            _uiState.update { it.copy(driveAudioUrl = url) }
        }

        fun setStatusDetail(message: String) {
            _uiState.update { it.copy(statusDetail = message) }
        }

        fun refreshAutoSubject() {
            if (_uiState.value.isRecording) return
            val auto = ScheduleMatcher.pickSubjectForNow(UniversitySubjects.current())
            _uiState.update { state ->
                val validCurrent = UniversitySubjects.pickerList().any { it.id == state.selectedSubjectId }
                val targetId = when {
                    auto != null -> auto.id
                    validCurrent -> state.selectedSubjectId
                    else -> SubjectItem.FREE_SESSION.id
                }
                state.copy(
                    selectedSubjectId = targetId,
                    autoSelectedSubjectId = auto?.id
                )
            }
        }

        fun addAnchor(tipo: AnchorType, texto: String) {
            val clean = texto.trim().ifBlank {
                when (tipo) {
                    AnchorType.IMPORTANTE -> "Punto clave marcado en vivo"
                    AnchorType.DUDA -> "Duda marcada para revisar"
                    AnchorType.NOTA -> "Nota rápida"
                }
            }
            val ts = formatElapsedTimestamp(_uiState.value.elapsedSeconds)
            val anchor = AnchorNote(timestamp = ts, tipo = tipo, texto = clean)
            var updatedList: List<AnchorNote> = emptyList()
            _uiState.update { state ->
                updatedList = listOf(anchor) + state.anchors
                state.copy(
                    anchors = updatedList,
                    statusDetail = "Ancla guardada en [$ts]: ${anchor.tipo.label}"
                )
            }
            activeAnchorsFile?.let { file ->
                LocalStudyRepository.saveAnchorsFile(file, updatedList)
            }
        }
    }
}
