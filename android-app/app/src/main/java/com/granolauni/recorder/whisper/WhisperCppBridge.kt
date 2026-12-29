package com.granolauni.recorder.whisper

import android.content.Context
import android.util.Log
import java.io.File

/**
 * Interfaz limpia para el motor de transcripción local (whisper.cpp u otro motor offline).
 */
interface WhisperEngine {
    val isReady: Boolean
    val isNativeCompiled: Boolean
    fun initialize(context: Context): Boolean
    fun transcribe(samples: FloatArray, language: String = "es", nThreads: Int = 4): String
    fun release()
}

/**
 * Enlace JNI directo con `app/src/main/cpp/whisper_jni_stub.cpp`.
 */
object WhisperCppNative {
    var libraryLoaded: Boolean = false
        private set

    init {
        libraryLoaded = try {
            System.loadLibrary("granola_whisper_jni")
            true
        } catch (e: UnsatisfiedLinkError) {
            Log.w("WhisperCppNative", "Librería nativa aún no compilada: ${e.message}")
            false
        }
    }

    external fun isRealWhisperCompiled(): Boolean
    external fun initContext(modelPath: String): Long
    external fun fullTranscribeChunk(
        contextPtr: Long,
        audioSamples: FloatArray,
        language: String,
        nThreads: Int
    ): String
    external fun freeContext(contextPtr: Long)
}

/**
 * Implementación optimizada para Xiaomi Redmi Note 14 (8 GB RAM · ARMv8.2-A FP16+DotProd):
 * - Modelo recomendado: `ggml-base-q5_1.bin` (~57 MB, descargado en Wi-Fi dentro de la app)
 * - Idioma forzado: `es`
 * - Hilos CPU: `n_threads = 4` (núcleos de rendimiento Cortex-A76/A78 + A55)
 */
class WhisperCppEngine(
    private val modelFileName: String = ModelDownloadManager.DEFAULT_MODEL_NAME
) : WhisperEngine {

    private var contextPtr: Long = 0L

    override val isReady: Boolean
        get() = contextPtr != 0L

    override val isNativeCompiled: Boolean
        get() = WhisperCppNative.libraryLoaded &&
            runCatching { WhisperCppNative.isRealWhisperCompiled() }.getOrDefault(false)

    override fun initialize(context: Context): Boolean {
        if (!WhisperCppNative.libraryLoaded) return false
        val modelFile = resolveModelFile(context) ?: return false
        if (contextPtr != 0L) return true
        contextPtr = WhisperCppNative.initContext(modelFile.absolutePath)
        return contextPtr != 0L
    }

    override fun transcribe(samples: FloatArray, language: String, nThreads: Int): String {
        if (samples.isEmpty()) return ""
        if (contextPtr == 0L) {
            return "[Audio VAD ${samples.size / 16_000}s grabado — descarga $modelFileName en la pantalla principal para transcribir localmente]"
        }
        return WhisperCppNative.fullTranscribeChunk(
            contextPtr = contextPtr,
            audioSamples = samples,
            language = language,
            nThreads = nThreads
        ).trim()
    }

    override fun release() {
        if (contextPtr != 0L && WhisperCppNative.libraryLoaded) {
            WhisperCppNative.freeContext(contextPtr)
            contextPtr = 0L
        }
    }

    private fun resolveModelFile(context: Context): File? {
        val localDownloaded = ModelDownloadManager.getModelFile(context, modelFileName)
        if (localDownloaded.exists() && localDownloaded.length() > 20_000_000L) {
            return localDownloaded
        }

        // Respaldo por si el modelo fue empaquetado manualmente en assets/models/
        return try {
            context.assets.open("models/$modelFileName").use { input ->
                localDownloaded.outputStream().use { output ->
                    input.copyTo(output)
                }
            }
            if (localDownloaded.length() > 20_000_000L) localDownloaded else null
        } catch (e: Exception) {
            Log.i("WhisperCppEngine", "Modelo $modelFileName pendiente de descarga: ${e.message}")
            null
        }
    }
}
