package com.granolauni.recorder.whisper

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import android.content.Context
import android.util.Log
import java.io.File
import java.nio.FloatBuffer
import java.nio.LongBuffer

/**
 * Detector real de actividad de voz basado en **Silero VAD (`silero_vad.onnx`)** vía ONNX Runtime.
 * Compatible tanto con Silero VAD v5 (`input`, `state`, `sr`) como v4 (`input`, `h`, `c`, `sr`).
 * Si el archivo no existe o hay algún error de tensor, cae de forma segura a `EnergyVadFallback`.
 */
class OnnxSileroVad private constructor(
    private val env: OrtEnvironment,
    private val session: OrtSession,
    private val threshold: Float = 0.45f,
    private val sampleRate: Long = 16_000L
) : VoiceActivityDetector, AutoCloseable {

    private val isV5 = session.inputNames.contains("state")
    private var stateV5 = FloatArray(2 * 1 * 128)
    private var contextV5 = FloatArray(64)
    private var hiddenH = FloatArray(2 * 1 * 64)
    private var cellC = FloatArray(2 * 1 * 64)
    private val srArray = longArrayOf(sampleRate)
    private val fallback = EnergyVadFallback(rmsThreshold = 260.0)

    fun resetState() {
        stateV5.fill(0f)
        contextV5.fill(0f)
        hiddenH.fill(0f)
        cellC.fill(0f)
    }

    private fun frameRms(frame: ShortArray, count: Int): Double {
        if (count <= 0) return 0.0
        var sumSq = 0.0
        for (i in 0 until count) {
            val s = frame[i].toDouble()
            sumSq += s * s
        }
        return kotlin.math.sqrt(sumSq / count)
    }

    override fun hasSpeech(frame: ShortArray, count: Int): Boolean {
        val rms = frameRms(frame, count)
        if (count < WINDOW_SIZE) {
            return rms >= 260.0
        }

        return runCatching {
            val window = FloatArray(WINDOW_SIZE) { i -> frame[i] / 32768.0f }
            val inputData = if (isV5) {
                FloatArray(64 + WINDOW_SIZE).also { merged ->
                    System.arraycopy(contextV5, 0, merged, 0, 64)
                    System.arraycopy(window, 0, merged, 64, WINDOW_SIZE)
                    System.arraycopy(window, WINDOW_SIZE - 64, contextV5, 0, 64)
                }
            } else {
                window
            }

            val inputTensor = OnnxTensor.createTensor(
                env,
                FloatBuffer.wrap(inputData),
                longArrayOf(1L, inputData.size.toLong())
            )
            val srTensor = OnnxTensor.createTensor(
                env,
                LongBuffer.wrap(srArray),
                longArrayOf()
            )

            val inputs = mutableMapOf<String, OnnxTensor>(
                "input" to inputTensor,
                "sr" to srTensor
            )

            val tempTensors = mutableListOf<OnnxTensor>(inputTensor, srTensor)

            if (isV5) {
                val stateTensor = OnnxTensor.createTensor(
                    env,
                    FloatBuffer.wrap(stateV5),
                    longArrayOf(2L, 1L, 128L)
                )
                inputs["state"] = stateTensor
                tempTensors.add(stateTensor)
            } else {
                val hTensor = OnnxTensor.createTensor(
                    env,
                    FloatBuffer.wrap(hiddenH),
                    longArrayOf(2L, 1L, 64L)
                )
                val cTensor = OnnxTensor.createTensor(
                    env,
                    FloatBuffer.wrap(cellC),
                    longArrayOf(2L, 1L, 64L)
                )
                inputs["h"] = hTensor
                inputs["c"] = cTensor
                tempTensors.add(hTensor)
                tempTensors.add(cTensor)
            }

            session.run(inputs).use { result ->
                val rawOut = result[0].value
                val outProb = when (rawOut) {
                    is Array<*> -> (rawOut.firstOrNull() as? FloatArray)?.firstOrNull() ?: 0f
                    is FloatArray -> rawOut.firstOrNull() ?: 0f
                    is Number -> rawOut.toFloat()
                    else -> 0f
                }

                if (isV5 && result.size() > 1) {
                    val nextState = result[1].value
                    copyNestedFloatState(nextState, stateV5)
                } else if (!isV5 && result.size() > 2) {
                    copyNestedFloatState(result[1].value, hiddenH)
                    copyNestedFloatState(result[2].value, cellC)
                }

                outProb >= threshold && rms >= MIN_SPEECH_RMS
            }.also {
                tempTensors.forEach { t -> runCatching { t.close() } }
            }
        }.getOrElse { err ->
            Log.w(TAG, "Error ejecutando Silero VAD, usando respaldo RMS: ${err.message}")
            fallback.hasSpeech(frame, count)
        }
    }

    private fun copyNestedFloatState(source: Any?, dest: FloatArray) {
        if (source == null) return
        var offset = 0
        fun walk(node: Any?) {
            when (node) {
                is FloatArray -> {
                    val len = node.size.coerceAtMost(dest.size - offset)
                    if (len > 0) {
                        System.arraycopy(node, 0, dest, offset, len)
                        offset += len
                    }
                }
                is Array<*> -> node.forEach { walk(it) }
            }
        }
        walk(source)
    }

    override fun close() {
        runCatching { session.close() }
    }

    companion object {
        private const val TAG = "OnnxSileroVad"
        private const val WINDOW_SIZE = 512 // 32 ms @ 16 kHz
        private const val MIN_SPEECH_RMS = 85.0

        fun createOrFallback(context: Context): VoiceActivityDetector {
            return runCatching {
                val modelFile = copySileroFromAssets(context)
                    ?: return EnergyVadFallback()
                val env = OrtEnvironment.getEnvironment()
                val options = OrtSession.SessionOptions().apply {
                    setIntraOpNumThreads(1)
                    setInterOpNumThreads(1)
                }
                val session = env.createSession(modelFile.absolutePath, options)
                Log.i(TAG, "Silero VAD ONNX cargado desde ${modelFile.name} (inputs=${session.inputNames})")
                OnnxSileroVad(env, session)
            }.getOrElse { err ->
                Log.w(TAG, "Usando EnergyVadFallback (no se pudo cargar Silero VAD): ${err.message}")
                EnergyVadFallback()
            }
        }

        private fun copySileroFromAssets(context: Context): File? {
            val outDir = File(context.filesDir, "models").apply { mkdirs() }
            val outFile = File(outDir, "silero_vad.onnx")
            if (outFile.exists() && outFile.length() > 100_000L) return outFile

            return runCatching {
                context.assets.open("models/silero_vad.onnx").use { input ->
                    outFile.outputStream().use { output ->
                        input.copyTo(output)
                    }
                }
                outFile
            }.getOrNull()
        }
    }
}
