package com.granolauni.recorder.whisper

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOn
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.util.concurrent.TimeUnit

sealed class ModelDownloadState {
    data object Idle : ModelDownloadState()
    data class Downloading(val percent: Int, val downloadedMb: Float, val totalMb: Float) :
        ModelDownloadState()
    data class Completed(val file: File) : ModelDownloadState()
    data class Failed(val error: String) : ModelDownloadState()
}

/**
 * Gestor del modelo `ggml-base-q5_1.bin` (~57 MB):
 * 1. Busca primero en almacenamiento interno (`filesDir/models/`) — descargado por Wi-Fi.
 * 2. Busca también en almacenamiento externo propio (`Android/data/com.softfonix.recorder/files/models/`)
 *    — escribible directamente vía `adb push` por cable USB sin root.
 */
object ModelDownloadManager {
    const val DEFAULT_MODEL_NAME = "ggml-base-q5_1.bin"
    const val DEFAULT_MODEL_URL =
        "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base-q5_1.bin"
    private const val MIN_VALID_BYTES = 20_000_000L

    private val client = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(120, TimeUnit.SECONDS)
        .followRedirects(true)
        .followSslRedirects(true)
        .build()

    fun getModelFile(context: Context, fileName: String = DEFAULT_MODEL_NAME): File {
        val dir = File(context.filesDir, "models").apply { mkdirs() }
        return File(dir, fileName)
    }

    fun getExternalModelFile(context: Context, fileName: String = DEFAULT_MODEL_NAME): File? {
        val dir = context.getExternalFilesDir("models") ?: return null
        dir.mkdirs()
        return File(dir, fileName)
    }

    fun findExistingModelFile(context: Context, fileName: String = DEFAULT_MODEL_NAME): File? {
        val internal = getModelFile(context, fileName)
        if (internal.exists() && internal.length() >= MIN_VALID_BYTES) {
            return internal
        }
        val external = getExternalModelFile(context, fileName)
        if (external != null && external.exists() && external.length() >= MIN_VALID_BYTES) {
            return external
        }
        return null
    }

    fun isModelAvailable(context: Context, fileName: String = DEFAULT_MODEL_NAME): Boolean {
        return findExistingModelFile(context, fileName) != null
    }

    fun downloadModel(
        context: Context,
        url: String = DEFAULT_MODEL_URL,
        fileName: String = DEFAULT_MODEL_NAME
    ): Flow<ModelDownloadState> = flow {
        val existing = findExistingModelFile(context, fileName)
        if (existing != null) {
            emit(ModelDownloadState.Completed(existing))
            return@flow
        }

        val target = getModelFile(context, fileName)
        val partFile = File(target.parentFile, "$fileName.part")
        emit(ModelDownloadState.Downloading(0, 0f, 57f))

        try {
            val request = Request.Builder().url(url).build()
            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) {
                    emit(ModelDownloadState.Failed("HTTP ${response.code} descargando el modelo."))
                    return@flow
                }
                val body = response.body
                    ?: run {
                        emit(ModelDownloadState.Failed("Respuesta vacía del servidor de modelos."))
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

                if (partFile.length() < MIN_VALID_BYTES) {
                    partFile.delete()
                    emit(ModelDownloadState.Failed("El archivo descargado parece incompleto."))
                    return@flow
                }

                if (target.exists()) target.delete()
                partFile.renameTo(target)
                emit(ModelDownloadState.Completed(target))
            }
        } catch (e: Exception) {
            partFile.delete()
            emit(ModelDownloadState.Failed("Error de red: ${e.message ?: "desconocido"}"))
        }
    }.flowOn(Dispatchers.IO)
}
