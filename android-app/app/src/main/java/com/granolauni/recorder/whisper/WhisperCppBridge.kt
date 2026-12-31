package com.granolauni.recorder.whisper

import android.content.Context
import android.util.Log
import com.granolauni.recorder.audio.AudioPreProcessor
import java.io.File
import java.util.Locale

/**
 * Interfaz limpia para el motor de transcripción local (whisper.cpp offline).
 */
interface WhisperEngine {
    val isReady: Boolean
    val isNativeCompiled: Boolean
    val loadedModelLabel: String?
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
        nThreads: Int,
        beamSize: Int,
        initialPrompt: String
    ): String
    external fun freeContext(contextPtr: Long)
}

/**
 * Motor whisper.cpp optimizado para Xiaomi Redmi Note 14 (ARMv8.2-A FP16+DotProd):
 * - Carga el tier seleccionado (`ggml-base-q8_0.bin` o `ggml-small-q5_1.bin`, con fallback a `base-q5_1`).
 * - Aplica preprocesado DSP (paso-alto 80 Hz + normalización + padding) antes de inferencia.
 * - Filtra alucinaciones típicas de silencio de Whisper.
 */
class WhisperCppEngine : WhisperEngine {

    private var contextPtr: Long = 0L
    private var loadedModelPath: String? = null
    override var loadedModelLabel: String? = null
        private set

    override val isReady: Boolean
        get() = contextPtr != 0L

    override val isNativeCompiled: Boolean
        get() = WhisperCppNative.libraryLoaded &&
            runCatching { WhisperCppNative.isRealWhisperCompiled() }.getOrDefault(false)

    override fun initialize(context: Context): Boolean {
        if (!WhisperCppNative.libraryLoaded) return false
        ModelDownloadManager.purgeLegacyTinyModel(context)

        val resolved = ModelDownloadManager.resolveBestAvailableModel(context) ?: return false
        val (label, modelFile) = resolved

        if (contextPtr != 0L && loadedModelPath == modelFile.absolutePath) {
            return true
        }
        if (contextPtr != 0L) {
            release()
        }

        contextPtr = WhisperCppNative.initContext(modelFile.absolutePath)
        if (contextPtr != 0L) {
            loadedModelPath = modelFile.absolutePath
            loadedModelLabel = label
            Log.i("WhisperCppEngine", "Modelo cargado: $label (${modelFile.name})")
            return true
        }
        return false
    }

    override fun transcribe(samples: FloatArray, language: String, nThreads: Int): String {
        if (samples.isEmpty() || contextPtr == 0L) return ""

        val processed = AudioPreProcessor.processForWhisper(samples)
        if (processed.isEmpty()) return ""

        val raw = WhisperCppNative.fullTranscribeChunk(
            contextPtr = contextPtr,
            audioSamples = processed,
            language = language,
            nThreads = nThreads,
            beamSize = BEAM_SIZE,
            initialPrompt = SPANISH_CLASS_PROMPT
        )
        return cleanWhisperHallucinations(raw)
    }

    override fun release() {
        if (contextPtr != 0L && WhisperCppNative.libraryLoaded) {
            WhisperCppNative.freeContext(contextPtr)
        }
        contextPtr = 0L
        loadedModelPath = null
        loadedModelLabel = null
    }

    companion object {
        /** Beam search: 1 = greedy (rápido); 3 = más preciso (recomendado). */
        const val BEAM_SIZE = 3

        /** Prompt neutro en español: fija idioma, tildes y puntuación. No contiene datos ficticios. */
        const val SPANISH_CLASS_PROMPT =
            "Transcripción de una clase universitaria en español. El profesor explica los conceptos con claridad, usando tildes y puntuación correctas."

        private val HALLUCINATION_SUBSTRINGS = listOf(
            "subtítulos realizados por",
            "subtitulos realizados por",
            "subtítulos por",
            "subtitulos por",
            "amara.org",
            "gracias por ver",
            "suscríbete al canal",
            "suscribete al canal",
            "transcripción automática",
            "no olvides suscribirte"
        )

        private val HALLUCINATION_EXACT = setOf(
            "[música]",
            "(música)",
            "[musica]",
            "(musica)",
            "[aplausos]",
            "(aplausos)",
            "[risas]",
            "(risas)",
            "[silencio]",
            "(silencio)",
            "[sonido]",
            "♪",
            "...",
            "."
        )

        fun cleanWhisperHallucinations(raw: String): String {
            var cleaned = raw
                .replace(Regex("\\[[^\\]]{1,24}\\]"), " ")
                .replace(Regex("\\([^\\)]{1,24}\\)"), { m ->
                    val lower = m.value.lowercase(Locale.ROOT)
                    if (lower in HALLUCINATION_EXACT) " " else m.value
                })
                .replace("♪", " ")
                .replace(Regex("\\s+"), " ")
                .trim()

            if (cleaned.isEmpty()) return ""

            val lower = cleaned.lowercase(Locale.ROOT)
            if (lower in HALLUCINATION_EXACT) return ""
            if (HALLUCINATION_SUBSTRINGS.any { lower.contains(it) }) return ""

            val alnumCount = cleaned.count { it.isLetterOrDigit() }
            if (alnumCount < 2) return ""

            return cleaned
        }
    }
}
