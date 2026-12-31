package com.granolauni.recorder.whisper

import kotlin.math.sqrt

data class VadAudioChunk(
    val startSeconds: Long,
    val samples: FloatArray
)

/**
 * Interfaz para detector de actividad de voz (Silero VAD ONNX o respaldo RMS).
 */
interface VoiceActivityDetector {
    fun hasSpeech(frame: ShortArray, count: Int): Boolean
}

class EnergyVadFallback(private val rmsThreshold: Double = 260.0) : VoiceActivityDetector {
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

/**
 * Segmentador en tiempo real por frases con pre-roll de 320 ms:
 * - No acumula silencio muerto mientras nadie habla.
 * - Al detectar voz, antepone los últimos 320 ms (pre-roll) para no recortar la primera sílaba.
 * - Emite rápido en pausas naturales (~1.8 s + 416 ms silencio, o frases cortas ~0.7 s + 736 ms silencio)
 *   o cada 5.6 s con solapamiento de 160 ms si el hablante no hace pausa.
 */
class SileroVadChunker(
    private val sampleRate: Int = 16_000,
    private val vad: VoiceActivityDetector = EnergyVadFallback()
) {
    private val preRollFrames = ArrayDeque<FloatArray>(PRE_ROLL_FRAME_COUNT + 1)
    private val buffer = ArrayList<Float>(MAX_CHUNK_SAMPLES + 2048)

    private var inSpeech = false
    private var chunkStartSeconds: Long = 0L
    private var voicedFrames = 0
    private var trailingSilenceSamples = 0

    @Volatile
    var lastRmsLevel: Float = 0f
        private set

    @Volatile
    var lastIsSpeech: Boolean = false
        private set

    fun push(pcm16: ShortArray, count: Int, elapsedMs: Long): VadAudioChunk? {
        if (count <= 0) return null

        val frameFloats = FloatArray(count)
        var sumSq = 0.0
        for (i in 0 until count) {
            val v = pcm16[i].toDouble()
            sumSq += v * v
            frameFloats[i] = pcm16[i] / 32768.0f
        }
        val rmsNorm = (sqrt(sumSq / count) / 6000.0).toFloat().coerceIn(0f, 1f)
        lastRmsLevel = rmsNorm

        val isVoice = vad.hasSpeech(pcm16, count)
        lastIsSpeech = isVoice

        if (!inSpeech) {
            if (isVoice) {
                inSpeech = true
                voicedFrames = 1
                trailingSilenceSamples = 0
                buffer.clear()

                var preRollSamples = 0
                for (pf in preRollFrames) {
                    for (s in pf) buffer.add(s)
                    preRollSamples += pf.size
                }
                val preRollMs = (preRollSamples * 1000L) / sampleRate
                chunkStartSeconds = ((elapsedMs - preRollMs).coerceAtLeast(0L)) / 1000L
                preRollFrames.clear()

                for (s in frameFloats) buffer.add(s)
            } else {
                appendPreRoll(frameFloats)
            }
            return null
        }

        // En frase activa
        for (s in frameFloats) buffer.add(s)
        if (isVoice) {
            voicedFrames++
            trailingSilenceSamples = 0
        } else {
            trailingSilenceSamples += count
        }

        val size = buffer.size

        // Descartar ruidos transitorios muy cortos (ej. golpe de lapicero o tos < 128 ms)
        if (voicedFrames < MIN_VOICED_FRAMES && trailingSilenceSamples >= TRANSIENT_DISCARD_SILENCE_SAMPLES) {
            resetUtterance()
            return null
        }

        val naturalPauseLong =
            size >= MIN_NATURAL_CHUNK_SAMPLES && trailingSilenceSamples >= NATURAL_PAUSE_SILENCE_SAMPLES
        val naturalPauseShort =
            size >= MIN_SHORT_CHUNK_SAMPLES && trailingSilenceSamples >= SHORT_PAUSE_SILENCE_SAMPLES
        val reachedMax = size >= MAX_CHUNK_SAMPLES

        if (naturalPauseLong || naturalPauseShort) {
            return emitChunk(carryOverlap = false, currentElapsedMs = elapsedMs)
        }
        if (reachedMax) {
            return emitChunk(carryOverlap = true, currentElapsedMs = elapsedMs)
        }
        return null
    }

    fun flushRemaining(): VadAudioChunk? {
        if (!inSpeech || buffer.isEmpty() || voicedFrames < MIN_VOICED_FRAMES) {
            resetUtterance()
            return null
        }
        return emitChunk(carryOverlap = false, currentElapsedMs = chunkStartSeconds * 1000L)
    }

    fun reset() {
        preRollFrames.clear()
        resetUtterance()
        lastRmsLevel = 0f
        lastIsSpeech = false
    }

    private fun appendPreRoll(frame: FloatArray) {
        if (preRollFrames.size >= PRE_ROLL_FRAME_COUNT) {
            preRollFrames.removeFirst()
        }
        preRollFrames.addLast(frame)
    }

    private fun emitChunk(carryOverlap: Boolean, currentElapsedMs: Long): VadAudioChunk {
        val samples = buffer.toFloatArray()
        val chunk = VadAudioChunk(
            startSeconds = chunkStartSeconds,
            samples = samples
        )

        buffer.clear()
        if (carryOverlap && samples.size > OVERLAP_SAMPLES) {
            val startIdx = samples.size - OVERLAP_SAMPLES
            for (i in startIdx until samples.size) {
                buffer.add(samples[i])
            }
            val overlapMs = (OVERLAP_SAMPLES * 1000L) / sampleRate
            chunkStartSeconds = ((currentElapsedMs - overlapMs).coerceAtLeast(0L)) / 1000L
            inSpeech = true
            voicedFrames = 2
            trailingSilenceSamples = 0
        } else {
            resetUtterance()
        }
        return chunk
    }

    private fun resetUtterance() {
        buffer.clear()
        inSpeech = false
        voicedFrames = 0
        trailingSilenceSamples = 0
    }

    companion object {
        private const val PRE_ROLL_FRAME_COUNT = 10 // 10 × 512 = 5120 (~320 ms)
        private const val MIN_VOICED_FRAMES = 4 // ~128 ms mínimo de voz real
        private const val TRANSIENT_DISCARD_SILENCE_SAMPLES = 10_240 // 640 ms

        private const val MIN_SHORT_CHUNK_SAMPLES = 11_200 // 0.7 s
        private const val SHORT_PAUSE_SILENCE_SAMPLES = 11_776 // 736 ms

        private const val MIN_NATURAL_CHUNK_SAMPLES = 28_800 // 1.8 s
        private const val NATURAL_PAUSE_SILENCE_SAMPLES = 6_656 // 416 ms

        private const val MAX_CHUNK_SAMPLES = 89_600 // 5.6 s
        private const val OVERLAP_SAMPLES = 2_560 // 160 ms
    }
}
