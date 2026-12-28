package com.granolauni.recorder.network

import android.content.Context
import com.granolauni.recorder.BuildConfig
import com.granolauni.recorder.model.AnchorNote
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.TimeUnit

data class IngestResult(
    val ok: Boolean,
    val statusCode: Int,
    val message: String,
    val savedOfflinePath: String? = null
)

/**
 * Cliente OkHttp que sincroniza la transcripción (.txt) + `notas_ancla_usuario`
 * hacia `POST /api/clases/ingest` enviando el header `x-app-key`.
 *
 * Si no hay señal Wi-Fi/datos al salir del aula, guarda un respaldo JSON local junto al
 * `.wav` para poder reintentar la sincronización más tarde.
 */
class ApiSyncClient(
    private val context: Context,
    private val baseUrlProvider: () -> String = { loadConfig(context).first },
    private val apiKeyProvider: () -> String = { loadConfig(context).second }
) {
    private val client = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .writeTimeout(45, TimeUnit.SECONDS)
        .build()

    suspend fun ingestClass(
        materiaId: String,
        duracionMinutos: Int,
        transcripcionRaw: String,
        notasAncla: List<AnchorNote>,
        driveAudioUrl: String?,
        backupDir: File?
    ): IngestResult = withContext(Dispatchers.IO) {
        val isoFormatter = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).apply {
            timeZone = TimeZone.getTimeZone("UTC")
        }

        val anchorsArray = JSONArray().apply {
            notasAncla.forEach { anchor ->
                put(
                    JSONObject().apply {
                        put("id", anchor.id)
                        put("timestamp", anchor.timestamp)
                        put("tipo", anchor.tipo.apiValue)
                        put("texto", anchor.texto)
                    }
                )
            }
        }

        val payloadJson = JSONObject().apply {
            put("materia_id", materiaId)
            put("fecha", isoFormatter.format(Date()))
            put("duracion_minutos", duracionMinutos.coerceAtLeast(1))
            put("transcripcion_raw", transcripcionRaw.ifBlank { "[00:00] Sin segmentos transcritos en esta prueba." })
            put("notas_ancla_usuario", anchorsArray)
            if (!driveAudioUrl.isNullOrBlank()) {
                put("drive_audio_url", driveAudioUrl.trim())
            }
        }.toString()

        // Respaldo inmediato en disco (junto al .wav para Autosync / reintentos)
        val backupFile = backupDir?.let { dir ->
            dir.mkdirs()
            val stamp = SimpleDateFormat("yyyy-MM-dd_HHmmss", Locale.US).format(Date())
            File(dir, "sync_payload_$stamp.json").apply { writeText(payloadJson) }
        }

        val cleanBase = baseUrlProvider().trim().trimEnd('/')
        val apiKey = apiKeyProvider().trim()
        val endpoint = "$cleanBase/api/clases/ingest"

        try {
            val request = Request.Builder()
                .url(endpoint)
                .addHeader("Content-Type", "application/json")
                .addHeader("x-app-key", apiKey)
                .post(payloadJson.toRequestBody("application/json; charset=utf-8".toMediaType()))
                .build()

            client.newCall(request).execute().use { response ->
                val body = response.body?.string().orEmpty()
                if (response.isSuccessful) {
                    IngestResult(
                        ok = true,
                        statusCode = response.code,
                        message = "Sincronizado con AulaGranola (HTTP ${response.code}).",
                        savedOfflinePath = backupFile?.absolutePath
                    )
                } else {
                    IngestResult(
                        ok = false,
                        statusCode = response.code,
                        message = "Error HTTP ${response.code}: ${body.take(140)}",
                        savedOfflinePath = backupFile?.absolutePath
                    )
                }
            }
        } catch (e: Exception) {
            IngestResult(
                ok = false,
                statusCode = -1,
                message = "Sin conexión (${e.message}). Respaldo guardado localmente.",
                savedOfflinePath = backupFile?.absolutePath
            )
        }
    }

    companion object {
        private const val PREFS_NAME = "aula_granola_prefs"
        private const val KEY_BASE_URL = "api_base_url"
        private const val KEY_API_KEY = "ingest_api_key"

        fun loadConfig(context: Context): Pair<String, String> {
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val url = prefs.getString(KEY_BASE_URL, BuildConfig.DEFAULT_API_BASE_URL)
                ?: BuildConfig.DEFAULT_API_BASE_URL
            val key = prefs.getString(KEY_API_KEY, BuildConfig.DEFAULT_INGEST_API_KEY)
                ?: BuildConfig.DEFAULT_INGEST_API_KEY
            return url to key
        }

        fun saveConfig(context: Context, baseUrl: String, apiKey: String) {
            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
                .putString(KEY_BASE_URL, baseUrl.trim())
                .putString(KEY_API_KEY, apiKey.trim())
                .apply()
        }
    }
}
