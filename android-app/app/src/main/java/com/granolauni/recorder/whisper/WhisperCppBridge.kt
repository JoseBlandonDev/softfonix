package com.granolauni.recorder.whisper

import android.content.Context
import android.util.Log
import java.io.File

/**
 * Interfaz limpia para el motor de transcripción local (whisper.cpp u otro motor offline).
 */
interface WhisperEngine {
    val isReady: Boolean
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
 * Implementación optimizada para Xiaomi Redmi Note 12 (Snapdragon 685 · 8 GB RAM):
 * - Modelo recomendado: `ggml-base-q5_1.bin` (~60 MB RAM, excelente balance velocidad/calidad)
 * - Idioma forzado: `es`
 * - Hilos CPU: `n_threads = 4` (usa los 4 núcleos grandes Cortex-A73 sin calentar el equipo)
 */
class WhisperCppEngine(
    private val modelFileName: String = "ggml-base-q5_1.bin"
) : WhisperEngine {

    private var contextPtr: Long = 0L

    override val isReady: Boolean
        get() = contextPtr != 0L

    override fun initialize(context: Context): Boolean {
        if (!WhisperCppNative.libraryLoaded) return false
        val modelFile = copyModelFromAssetsIfNeeded(context, modelFileName) ?: return false
        contextPtr = WhisperCppNative.initContext(modelFile.absolutePath)
        return contextPtr != 0L
    }

    override fun transcribe(samples: FloatArray, language: String, nThreads: Int): String {
        if (samples.isEmpty()) return ""
        if (contextPtr == 0L) {
            // Modo esqueleto seguro cuando el binario ggml-base-q5_1.bin aún no está instalado
            return "[Bloque VAD de ${samples.size / 16_000}s capturado — agrega $modelFileName según SETUP_ANDROID.md]"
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

    private fun copyModelFromAssetsIfNeeded(context: Context, fileName: String): File? {
        val targetDir = File(context.filesDir, "models").apply { mkdirs() }
        val targetFile = File(targetDir, fileName)
        if (targetFile.exists() && targetFile.length() > 1_000_000L) {
            return targetFile
        }

        return try {
            context.assets.open("models/$fileName").use { input ->
                targetFile.outputStream().use { output ->
                    input.copyTo(output)
                }
            }
            targetFile
        } catch (e: Exception) {
            Log.i("WhisperCppEngine", "Modelo $fileName no encontrado en assets/models/: ${e.message}")
            null
        }
    }
}
