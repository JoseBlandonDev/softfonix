package com.granolauni.recorder.audio

import android.content.Context
import android.os.Environment
import java.io.File
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Escritor streaming PCM 16 kHz · mono · 16-bit hacia formato .wav estándar.
 * Guarda directamente en:
 *   Documentos/Clases/[Materia]/YYYY-MM-DD.wav
 * (si ya existe una grabación el mismo día, agrega sufijo _HHmm para no sobrescribir).
 * Listo para sincronizar automáticamente con Google Drive mediante Autosync.
 */
class WavFileWriter(
    val targetFile: File,
    private val sampleRate: Int = 16_000,
    private val channels: Short = 1,
    private val bitsPerSample: Short = 16
) {
    private var raf: RandomAccessFile? = null
    private var dataBytesWritten: Long = 0L

    fun open() {
        targetFile.parentFile?.mkdirs()
        raf = RandomAccessFile(targetFile, "rw").apply {
            setLength(0)
            write(ByteArray(44)) // Reserva cabecera RIFF/WAVE
        }
        dataBytesWritten = 0L
    }

    @Synchronized
    fun writePcm16(samples: ShortArray, count: Int) {
        val out = raf ?: return
        if (count <= 0) return

        val byteBuffer = ByteBuffer.allocate(count * 2).order(ByteOrder.LITTLE_ENDIAN)
        for (i in 0 until count) {
            byteBuffer.putShort(samples[i])
        }
        out.write(byteBuffer.array())
        dataBytesWritten += (count * 2).toLong()
    }

    @Synchronized
    fun flushHeader() {
        val out = raf ?: return
        runCatching {
            val pos = out.filePointer
            writeWavHeader(out, dataBytesWritten)
            out.seek(pos)
        }
    }

    @Synchronized
    fun close() {
        val out = raf ?: return
        try {
            writeWavHeader(out, dataBytesWritten)
        } finally {
            out.close()
            raf = null
        }
    }

    private fun writeWavHeader(out: RandomAccessFile, totalAudioLen: Long) {
        val totalDataLen = totalAudioLen + 36
        val byteRate = sampleRate * channels * (bitsPerSample / 8)
        val blockAlign = (channels * (bitsPerSample / 8)).toShort()

        val header = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN).apply {
            put("RIFF".toByteArray(Charsets.US_ASCII))
            putInt(totalDataLen.toInt())
            put("WAVE".toByteArray(Charsets.US_ASCII))
            put("fmt ".toByteArray(Charsets.US_ASCII))
            putInt(16) // PCM subchunk size
            putShort(1) // PCM audio format = 1
            putShort(channels)
            putInt(sampleRate)
            putInt(byteRate)
            putShort(blockAlign)
            putShort(bitsPerSample)
            put("data".toByteArray(Charsets.US_ASCII))
            putInt(totalAudioLen.toInt())
        }

        out.seek(0)
        out.write(header.array())
    }

    companion object {
        fun resolveLectureWavFile(context: Context, subjectFolderName: String, now: Date = Date()): File {
            val dateStr = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(now)
            val timeStr = SimpleDateFormat("HHmmss", Locale.US).format(now)

            // Preferimos carpeta pública Documentos/Clases/[Materia] para acceso fácil o Autosync a Drive.
            val docsRoot = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS)
            val preferredDir = File(docsRoot, "Clases/$subjectFolderName")
            val dir = if (preferredDir.exists() || preferredDir.mkdirs()) {
                preferredDir
            } else {
                // Fallback seguro de scoped storage
                File(context.getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS), "Clases/$subjectFolderName")
                    .apply { mkdirs() }
            }

            return File(dir, "${dateStr}_${timeStr}.wav")
        }
    }
}
