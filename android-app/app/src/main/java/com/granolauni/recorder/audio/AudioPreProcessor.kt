package com.granolauni.recorder.audio

import kotlin.math.abs
import kotlin.math.sqrt

/**
 * Preprocesador DSP ligero para mejorar la claridad de voz lejana antes de inferencia Whisper:
 * 1. Filtro paso-alto de 1er orden (~80 Hz) para eliminar zumbido de red/AC y offset DC.
 * 2. Normalización de pico (target 0.82f, ganancia máxima 8x) con descarte de silencio puro.
 * 3. Padding silencioso al inicio (150 ms) y final (200 ms) para evitar recortes de sílabas.
 */
object AudioPreProcessor {
    private const val HIGH_PASS_ALPHA = 0.9695f
    private const val MIN_RMS_THRESHOLD = 0.004f
    private const val TARGET_PEAK = 0.82f
    private const val MAX_GAIN = 8.0f
    private const val LEAD_PAD_SAMPLES = 2_400 // 150 ms @ 16 kHz
    private const val TAIL_PAD_SAMPLES = 3_200 // 200 ms @ 16 kHz

    fun processForWhisper(samples: FloatArray): FloatArray {
        if (samples.isEmpty()) return FloatArray(0)

        val filtered = FloatArray(samples.size)
        var prevX = 0f
        var prevY = 0f
        var sumSq = 0.0
        var peak = 0f

        for (i in samples.indices) {
            val x = samples[i]
            val y = HIGH_PASS_ALPHA * (prevY + x - prevX)
            prevX = x
            prevY = y
            filtered[i] = y
            val a = abs(y)
            if (a > peak) peak = a
            sumSq += (y * y).toDouble()
        }

        val rms = sqrt(sumSq / samples.size).toFloat()
        if (rms < MIN_RMS_THRESHOLD || peak < 1e-4f) {
            return FloatArray(0)
        }

        val gain = (TARGET_PEAK / peak).coerceIn(1.0f, MAX_GAIN)
        val out = FloatArray(LEAD_PAD_SAMPLES + filtered.size + TAIL_PAD_SAMPLES)
        for (i in filtered.indices) {
            out[LEAD_PAD_SAMPLES + i] = (filtered[i] * gain).coerceIn(-0.98f, 0.98f)
        }
        return out
    }
}
