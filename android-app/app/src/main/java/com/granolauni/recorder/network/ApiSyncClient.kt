package com.granolauni.recorder.network

import android.content.Context
import android.os.Environment
import com.granolauni.recorder.BuildConfig
import com.granolauni.recorder.model.AnchorNote
import com.granolauni.recorder.model.ScheduleSlot
import com.granolauni.recorder.model.SubjectItem
import com.granolauni.recorder.model.UniversitySubjects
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

data class HealthCheckResult(
    val ok: Boolean,
    val storageMode: String,
    val authValid: Boolean?,
    val materiasCount: Int,
    val message: String
)

/**
 * Cliente OkHttp que sincroniza con Vercel + Supabase:
 * - `POST /api/clases/ingest` (con `x-app-key`, `materia_id` + `materia_codigo` fallback)
 * - `GET /api/health` (verificación rápida de conectividad y clave)
 * - `GET /api/materias` (actualiza el horario y nombres reales desde Supabase)
 * - Cola de reintentos offline para `sync_payload_*.json` guardados sin Wi-Fi/datos.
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
        materiaCodigo: String,
        materiaNombre: String? = null,
        materiaColorHex: String? = null,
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
            put("materia_codigo", materiaCodigo)
            if (!materiaNombre.isNullOrBlank()) {
                put("materia_nombre", materiaNombre.trim())
            }
            if (!materiaColorHex.isNullOrBlank()) {
                put("materia_color_hex", materiaColorHex.trim())
            }
            put("fecha", isoFormatter.format(Date()))
            put("duracion_minutos", duracionMinutos.coerceAtLeast(1))
            put(
                "transcripcion_raw",
                transcripcionRaw.ifBlank { "[00:00] Sin segmentos transcritos en esta grabación." }
            )
            put("notas_ancla_usuario", anchorsArray)
            if (!driveAudioUrl.isNullOrBlank()) {
                put("drive_audio_url", driveAudioUrl.trim())
            }
        }.toString()

        // Respaldo inmediato en disco (junto al .wav para Autosync / reintentos offline)
        val backupFile = backupDir?.let { dir ->
            dir.mkdirs()
            val stamp = SimpleDateFormat("yyyy-MM-dd_HHmmss", Locale.US).format(Date())
            File(dir, "sync_payload_$stamp.json").apply { writeText(payloadJson) }
        }

        val result = postRawPayload(payloadJson)
        if (result.ok && backupFile != null && backupFile.exists()) {
            // Ya fue sincronizada con éxito; movemos a .sent.json o borramos para no reenviarla
            backupFile.delete()
        }
        result.copy(savedOfflinePath = backupFile?.takeIf { it.exists() }?.absolutePath)
    }

    private fun postRawPayload(payloadJson: String): IngestResult {
        val cleanBase = baseUrlProvider().trim().trimEnd('/')
        val apiKey = apiKeyProvider().trim()
        val endpoint = "$cleanBase/api/clases/ingest"

        return try {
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
                        message = "Sincronizado con Softfonix (HTTP ${response.code})."
                    )
                } else {
                    IngestResult(
                        ok = false,
                        statusCode = response.code,
                        message = "Error HTTP ${response.code}: ${body.take(140)}"
                    )
                }
            }
        } catch (e: Exception) {
            IngestResult(
                ok = false,
                statusCode = -1,
                message = "Sin conexión (${e.message}). Respaldo guardado localmente."
            )
        }
    }

    suspend fun testHealth(): HealthCheckResult = withContext(Dispatchers.IO) {
        val cleanBase = baseUrlProvider().trim().trimEnd('/')
        val apiKey = apiKeyProvider().trim()
        val endpoint = "$cleanBase/api/health"
        try {
            val request = Request.Builder()
                .url(endpoint)
                .addHeader("x-app-key", apiKey)
                .get()
                .build()

            client.newCall(request).execute().use { response ->
                val raw = response.body?.string().orEmpty()
                if (!response.isSuccessful) {
                    return@withContext HealthCheckResult(
                        ok = false,
                        storageMode = "unknown",
                        authValid = null,
                        materiasCount = 0,
                        message = "HTTP ${response.code} en /api/health"
                    )
                }
                val json = JSONObject(raw)
                val storageMode = json.optString("storage_mode", "local")
                val authValid = if (json.isNull("auth_valid")) null else json.optBoolean("auth_valid")
                val count = json.optInt("materias_count", 0)
                val ok = json.optBoolean("ok", false) && authValid != false
                HealthCheckResult(
                    ok = ok,
                    storageMode = storageMode,
                    authValid = authValid,
                    materiasCount = count,
                    message = when {
                        authValid == false -> "Clave x-app-key inválida para este servidor."
                        ok -> "Conectado ($storageMode) · $count materias disponibles."
                        else -> json.optString("db_error", "Error de salud en el backend.")
                    }
                )
            }
        } catch (e: Exception) {
            HealthCheckResult(
                ok = false,
                storageMode = "offline",
                authValid = null,
                materiasCount = 0,
                message = "No se pudo conectar: ${e.message}"
            )
        }
    }

    suspend fun fetchAndCacheRemoteSubjects(): List<SubjectItem>? = withContext(Dispatchers.IO) {
        val cleanBase = baseUrlProvider().trim().trimEnd('/')
        val endpoint = "$cleanBase/api/materias"
        runCatching {
            val request = Request.Builder().url(endpoint).get().build()
            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) return@withContext null
                val raw = response.body?.string().orEmpty()
                val parsed = parseSubjectsResponse(raw)
                if (parsed.isNotEmpty()) {
                    val clean = parsed.filterNot { it.id.startsWith("11111111-1111-4111-8111-") }
                    if (clean.isNotEmpty()) {
                        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
                            .putString(KEY_CACHED_SUBJECTS, raw)
                            .apply()
                        com.granolauni.recorder.data.LocalStudyRepository.saveSubjects(context, clean)
                    }
                    return@withContext clean.takeIf { it.isNotEmpty() }
                }
                null
            }
        }.getOrNull()
    }

    suspend fun retryPendingOfflinePayloads(): Pair<Int, Int> = withContext(Dispatchers.IO) {
        val files = findPendingOfflineFiles(context)
        var sentOk = 0
        for (file in files) {
            val raw = runCatching { file.readText() }.getOrNull() ?: continue
            val res = postRawPayload(raw)
            if (res.ok) {
                sentOk++
                file.delete()
            }
        }
        sentOk to files.size
    }

    companion object {
        private const val PREFS_NAME = "softfonix_prefs"
        private const val KEY_BASE_URL = "api_base_url"
        private const val KEY_API_KEY = "ingest_api_key"
        private const val KEY_DRIVE_URL = "drive_folder_url"
        private const val KEY_CACHED_SUBJECTS = "cached_subjects_json"

        fun loadConfig(context: Context): Pair<String, String> {
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val url = prefs.getString(KEY_BASE_URL, BuildConfig.DEFAULT_API_BASE_URL)
                ?: BuildConfig.DEFAULT_API_BASE_URL
            val key = prefs.getString(KEY_API_KEY, BuildConfig.DEFAULT_INGEST_API_KEY)
                ?: BuildConfig.DEFAULT_INGEST_API_KEY
            return url to key
        }

        fun loadDriveUrl(context: Context): String {
            return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getString(KEY_DRIVE_URL, "")
                .orEmpty()
        }

        fun saveConfig(context: Context, baseUrl: String, apiKey: String, driveUrl: String? = null) {
            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit().apply {
                putString(KEY_BASE_URL, baseUrl.trim().trimEnd('/'))
                putString(KEY_API_KEY, apiKey.trim())
                if (driveUrl != null) putString(KEY_DRIVE_URL, driveUrl.trim())
                apply()
            }
        }

        fun hydrateCachedSubjects(context: Context) {
            com.granolauni.recorder.data.LocalStudyRepository.loadSubjects(context)
        }

        fun findPendingOfflineFiles(context: Context): List<File> {
            val roots = listOfNotNull(
                File(
                    Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS),
                    "Clases"
                ),
                context.getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS)?.let {
                    File(it, "Clases")
                }
            ).distinctBy { it.absolutePath }

            return roots.flatMap { root ->
                if (!root.exists()) emptyList()
                else root.walkTopDown()
                    .filter { it.isFile && it.name.startsWith("sync_payload_") && it.name.endsWith(".json") }
                    .toList()
            }
        }

        private fun parseSubjectsResponse(rawJson: String): List<SubjectItem> = runCatching {
            val root = JSONObject(rawJson)
            val arr = root.optJSONArray("materias") ?: return@runCatching emptyList()
            val out = mutableListOf<SubjectItem>()
            for (i in 0 until arr.length()) {
                val obj = arr.getJSONObject(i)
                val id = obj.optString("id")
                val codigo = obj.optString("codigo")
                val nombre = obj.optString("nombre")
                val colorStr = obj.optString("color_hex", "#10B981").removePrefix("#")
                val colorLong = ("FF$colorStr").toLongOrNull(16) ?: 0xFF10B981L
                val folderName = nombre
                    .replace(Regex("[^A-Za-z0-9]+"), "_")
                    .trim('_')
                    .ifBlank { codigo }

                val horarioArr = obj.optJSONArray("horario_json") ?: JSONArray()
                val slots = mutableListOf<ScheduleSlot>()
                for (j in 0 until horarioArr.length()) {
                    val slot = horarioArr.getJSONObject(j)
                    val startParts = slot.optString("hora_inicio", "07:00").split(":")
                    val endParts = slot.optString("hora_fin", "08:40").split(":")
                    slots.add(
                        ScheduleSlot(
                            isoDayOfWeek = slot.optInt("dia_semana", 2),
                            startHour = startParts.getOrNull(0)?.toIntOrNull() ?: 7,
                            startMinute = startParts.getOrNull(1)?.toIntOrNull() ?: 0,
                            endHour = endParts.getOrNull(0)?.toIntOrNull() ?: 8,
                            endMinute = endParts.getOrNull(1)?.toIntOrNull() ?: 40,
                            aula = slot.optString("aula", "")
                        )
                    )
                }

                if (id.isNotBlank() && codigo.isNotBlank()) {
                    out.add(
                        SubjectItem(
                            id = id,
                            codigo = codigo,
                            nombre = nombre,
                            colorHex = colorLong,
                            folderName = folderName,
                            schedule = slots
                        )
                    )
                }
            }
            out
        }.getOrDefault(emptyList())
    }
}
