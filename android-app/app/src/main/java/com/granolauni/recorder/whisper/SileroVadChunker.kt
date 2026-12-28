package com.granolauni.recorder.whisper

import kotlin.math.sqrt

data class VadAudioChunk(
    val startSeconds: Long,
    val samples: FloatArray
)

/**
 * Segmentador en bloques de 10–15 segundos con detección de actividad de voz (VAD).
 *
 * Incluye un detector de energía RMS ligero listo para funcionar desde el día 1, y una
 * interfaz limpia (`VoiceActivityDetector`) para conectar el modelo **Silero VAD**
 * (`silero_vad.onnx`) vía ONNX Runtime Android (ver `SETUP_ANDROID.md`).
 */
interface VoiceActivityDetector {
    fun hasSpeech(frame: ShortArray, count: Int): Boolean
}

class EnergyVadFallback(private val rmsThreshold: Double = 320.0) : VoiceActivityDetector {
    override fun hasSpeech(frame: ShortArray, count: Int): Boolean {
        if (count <= 0) return false
        var sumSq = 0.0
        for (i in 0 until count) {
            val s = frame[i].toDouble()
            sumSq += s * s
        }
        val rms = sqrt(sumSq / count)
        return rms >= rmsThreshold
    }
}

class SileroVadChunker(
    private val sampleRate: Int = 16_000,
    private val minChunkSeconds: Int = 10,
    private val maxChunkSeconds: Int = 15,
    private val silenceBreakMs: Int = 800,
    private val vad: VoiceActivityDetector = EnergyVadFallback()
) {
    private val buffer = ArrayList<Float>(sampleRate * maxChunkSeconds)
    private var chunkStartSeconds: Long = 0L
    private var speechDetectedInChunk = false
    private var trailingSilenceSamples = 0

    private val minSamples = sampleRate * minChunkSeconds
    private val maxSamples = sampleRate * maxChunkSeconds
    private val silenceBreakSamples = (sampleRate * silenceBreakMs) / 1000

    /**
     * Alimenta PCM 16-bit mono y devuelve un bloque listo para enviar a whisper.cpp
     * cuando alcanza 10–15 s o detecta pausa natural tras al menos 10 s de habla.
     */
    fun push(pcm16: ShortArray, count: Int, elapsedSeconds: Long): VadAudioChunk? {
        if (count <= 0) return null

        val isVoice = vad.hasSpeech(pcm16, count)
        if (buffer.isEmpty()) {
            chunkStartSeconds = elapsedSeconds
        }

        if (isVoice) {
            speechDetectedInChunk = true
            trailingSilenceSamples = 0
        } else {
            trailingSilenceSamples += count
        }

        for (i in 0 until count) {
            buffer.add(pcm16[i] / 32768.0f)
        }

        val reachedMax = buffer.size >= maxSamples
        val reachedNaturalPause = buffer.size >= minSamples && trailingSilenceSamples >= silenceBreakSamples

        if (reachedMax || reachedNaturalPause) {
            return flushInternal(onlyIfSpeech = true)
        }
        return null
    }

    fun flushRemaining(): VadAudioChunk? = flushInternal(onlyIfSpeech = true)

    private fun flushInternal(onlyIfSpeech: Boolean): VadAudioChunk? {
        if (buffer.isEmpty()) return null
        val shouldEmit = !onlyIfSpeech || speechDetectedInChunk
        val chunk = if (shouldEmit) {
            VadAudioChunk(
                startSeconds = chunkStartSeconds,
                samples = buffer.toFloatArray()
            )
        } else {
            null
        }
        buffer.clear()
        speechDetectedInChunk = false
        trailingSilenceSamples = 0
        return chunk
    }
}
