package com.granolauni.recorder.whisper

import android.content.Context
import android.util.Log
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOn
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.util.concurrent.TimeUnit

enum class WhisperModelTier(
    val id: String,
    val fileName: String,
    val label: String,
    val approxMb: Int,
    val url: String,
    val minValidBytes: Long
) {
    BASE_Q8_0(
        id = "base_q8_0",
        fileName = "ggml-base-q8_0.bin",
        label = "Equilibrado · Tiempo Real (Base Q8 · 78 MB)",
        approxMb = 78,
        url = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base-q8_0.bin",
        minValidBytes = 75_000_000L
    ),
    SMALL_Q5_1(
        id = "small_q5_1",
        fileName = "ggml-small-q5_1.bin",
        label = "Alta Precisión Español (Small Q5 · 181 MB)",
        approxMb = 181,
        url = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin",
        minValidBytes = 175_000_000L
    );

    companion object {
        fun fromId(id: String?): WhisperModelTier =
            entries.firstOrNull { it.id == id } ?: BASE_Q8_0
    }
}

sealed class ModelDownloadState {
    data object Idle : ModelDownloadState()
    data class Downloading(
        val tier: WhisperModelTier,
        val percent: Int,
        val downloadedMb: Float,
        val totalMb: Float
    ) : ModelDownloadState()
    data class Completed(val tier: WhisperModelTier, val file: File) : ModelDownloadState()
    data class Failed(val tier: WhisperModelTier, val error: String) : ModelDownloadState()
}

/**
 * Gestor de modelos Whisper offline:
 * - Default recomendado: `ggml-base-q8_0.bin` (~78 MB, rápido y preciso con DotProd).
 * - Opcional alta precisión: `ggml-small-q5_1.bin` (~181 MB).
 * - Compatible temporalmente con `ggml-base-q5_1.bin` si ya existe en disco.
 * - Elimina automáticamente el antiguo `ggml-tiny-q5_1.bin` de v0.3.5.
 */
object ModelDownloadManager {
    private const val TAG = "ModelDownloadManager"
    private const val PREFS_NAME = "softfonix_prefs"
    private const val KEY_SELECTED_MODEL_TIER = "selected_whisper_model_tier"
    private const val LEGACY_TINY_FILE = "ggml-tiny-q5_1.bin"
    private const val LEGACY_BASE_Q5_FILE = "ggml-base-q5_1.bin"
    private const val LEGACY_BASE_Q5_MIN_BYTES = 55_000_000L

    const val DEFAULT_MODEL_NAME = "ggml-base-q8_0.bin"

    private val client = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(180, TimeUnit.SECONDS)
        .followRedirects(true)
        .followSslRedirects(true)
        .build()

    fun getSelectedTier(context: Context): WhisperModelTier {
        val id = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getString(KEY_SELECTED_MODEL_TIER, WhisperModelTier.BASE_Q8_0.id)
        return WhisperModelTier.fromId(id)
    }

    fun setSelectedTier(context: Context, tier: WhisperModelTier) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
            .putString(KEY_SELECTED_MODEL_TIER, tier.id)
            .apply()
    }

    fun purgeLegacyTinyModel(context: Context) {
        runCatching {
            val internalTiny = File(File(context.filesDir, "models"), LEGACY_TINY_FILE)
            if (internalTiny.exists()) {
                val ok = internalTiny.delete()
                Log.i(TAG, "Eliminado modelo legacy interno $LEGACY_TINY_FILE: $ok")
            }
            val internalTinyPart = File(File(context.filesDir, "models"), "$LEGACY_TINY_FILE.part")
            if (internalTinyPart.exists()) internalTinyPart.delete()

            val externalDir = context.getExternalFilesDir("models")
            if (externalDir != null) {
                val extTiny = File(externalDir, LEGACY_TINY_FILE)
                if (extTiny.exists()) {
                    val ok = extTiny.delete()
                    Log.i(TAG, "Eliminado modelo legacy externo $LEGACY_TINY_FILE: $ok")
                }
            }
        }
    }

    fun getModelFile(context: Context, fileName: String): File {
        val dir = File(context.filesDir, "models").apply { mkdirs() }
        return File(dir, fileName)
    }

    fun getExternalModelFile(context: Context, fileName: String): File? {
        val dir = context.getExternalFilesDir("models") ?: return null
        dir.mkdirs()
        return File(dir, fileName)
    }

    fun findExistingModelFile(
        context: Context,
        fileName: String,
        minValidBytes: Long = 50_000_000L
    ): File? {
        val internal = getModelFile(context, fileName)
        if (internal.exists() && internal.length() >= minValidBytes) {
            return internal
        }
        val external = getExternalModelFile(context, fileName)
        if (external != null && external.exists() && external.length() >= minValidBytes) {
            return external
        }
        return null
    }

    fun isTierAvailable(context: Context, tier: WhisperModelTier): Boolean {
        return findExistingModelFile(context, tier.fileName, tier.minValidBytes) != null
    }

    /**
     * Resuelve el mejor modelo disponible dando prioridad al tier elegido por el usuario,
     * luego al otro tier si ya está descargado, y finalmente a un `ggml-base-q5_1.bin` previo.
     */
    fun resolveBestAvailableModel(
        context: Context,
        preferredTier: WhisperModelTier = getSelectedTier(context)
    ): Pair<String, File>? {
        findExistingModelFile(context, preferredTier.fileName, preferredTier.minValidBytes)?.let {
            return preferredTier.label to it
        }
        for (tier in WhisperModelTier.entries) {
            if (tier == preferredTier) continue
            findExistingModelFile(context, tier.fileName, tier.minValidBytes)?.let {
                return tier.label to it
            }
        }
        findExistingModelFile(context, LEGACY_BASE_Q5_FILE, LEGACY_BASE_Q5_MIN_BYTES)?.let {
            return "Base Q5 previo (ggml-base-q5_1.bin)" to it
        }
        return null
    }

    fun isAnyModelAvailable(context: Context): Boolean =
        resolveBestAvailableModel(context) != null

    fun activeModelLabel(context: Context): String? =
        resolveBestAvailableModel(context)?.first

    fun downloadModel(
        context: Context,
        tier: WhisperModelTier = getSelectedTier(context)
    ): Flow<ModelDownloadState> = flow {
        val existing = findExistingModelFile(context, tier.fileName, tier.minValidBytes)
        if (existing != null) {
            setSelectedTier(context, tier)
            emit(ModelDownloadState.Completed(tier, existing))
            return@flow
        }

        val target = getModelFile(context, tier.fileName)
        val partFile = File(target.parentFile, "${tier.fileName}.part")
        emit(ModelDownloadState.Downloading(tier, 0, 0f, tier.approxMb.toFloat()))

        try {
            val request = Request.Builder().url(tier.url).build()
            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) {
                    emit(
                        ModelDownloadState.Failed(
                            tier,
                            "HTTP ${response.code} descargando ${tier.fileName}."
                        )
                    )
                    return@flow
                }
                val body = response.body ?: run {
                    emit(
                        ModelDownloadState.Failed(
                            tier,
                            "Respuesta vacía del servidor de modelos."
                        )
                    )
                    return@flow
                }

                val totalBytes = body.contentLength().coerceAtLeast(1L)
                var copied = 0L
                var lastPct = -1

                body.byteStream().use { input ->
                    partFile.outputStream().use { output ->
                        val buffer = ByteArray(16 * 1024)
                        while (true) {
                            val read = input.read(buffer)
                            if (read <= 0) break
                            output.write(buffer, 0, read)
                            copied += read
                            val pct = ((copied * 100L) / totalBytes).toInt().coerceIn(0, 100)
                            if (pct != lastPct) {
                                lastPct = pct
                                emit(
                                    ModelDownloadState.Downloading(
                                        tier = tier,
                                        percent = pct,
                                        downloadedMb = copied / (1024f * 1024f),
                                        totalMb = totalBytes / (1024f * 1024f)
                                    )
                                )
                            }
                        }
                        output.flush()
                    }
                }

                if (partFile.length() < tier.minValidBytes) {
                    val actualLen = partFile.length()
                    partFile.delete()
                    emit(
                        ModelDownloadState.Failed(
                            tier,
                            "El archivo descargado parece incompleto ($actualLen bytes)."
                        )
                    )
                    return@flow
                }

                if (target.exists()) target.delete()
                partFile.renameTo(target)
                purgeLegacyTinyModel(context)
                setSelectedTier(context, tier)
                emit(ModelDownloadState.Completed(tier, target))
            }
        } catch (e: Exception) {
            partFile.delete()
            emit(
                ModelDownloadState.Failed(
                    tier,
                    "Error de red: ${e.message ?: "desconocido"}"
                )
            )
        }
    }.flowOn(Dispatchers.IO)
}
