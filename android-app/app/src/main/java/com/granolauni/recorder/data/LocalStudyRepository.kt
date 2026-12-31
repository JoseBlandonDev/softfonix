package com.granolauni.recorder.data

import android.content.Context
import android.os.Environment
import android.util.Log
import com.granolauni.recorder.model.AnchorNote
import com.granolauni.recorder.model.AnchorType
import com.granolauni.recorder.model.SavedLectureSession
import com.granolauni.recorder.model.ScheduleSlot
import com.granolauni.recorder.model.SubjectItem
import com.granolauni.recorder.model.UniversitySubjects
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID

/**
 * Repositorio 100% local-first (sin necesidad de nube ni API):
 * - Materias creadas por el usuario: `filesDir/softfonix_user_subjects.json`
 * - Índice de sesiones grabadas: `filesDir/softfonix_sessions.json`
 * - Transcripción incremental en tiempo real: `appendTranscriptLine()` con flush + fd.sync()
 * - Auto-limpieza de cualquier caché legacy de demostración (`11111111-1111-4111-8111-*`).
 */
object LocalStudyRepository {
    private const val TAG = "LocalStudyRepo"
    private const val PREFS_NAME = "softfonix_prefs"
    private const val KEY_CACHED_SUBJECTS = "cached_subjects_json"
    private const val KEY_AUTO_API_SYNC = "auto_api_sync_enabled"
    private const val LEGACY_DEMO_PREFIX = "11111111-1111-4111-8111-"

    private const val SUBJECTS_FILE = "softfonix_user_subjects.json"
    private const val SESSIONS_FILE = "softfonix_sessions.json"

    private val fileLock = Any()

    fun purgeLegacyFakeCache(context: Context) {
        runCatching {
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val raw = prefs.getString(KEY_CACHED_SUBJECTS, null)
            if (raw != null && raw.contains(LEGACY_DEMO_PREFIX)) {
                prefs.edit().remove(KEY_CACHED_SUBJECTS).apply()
                Log.i(TAG, "Caché de materias de demostración eliminada automáticamente.")
            }
            val file = File(context.filesDir, SUBJECTS_FILE)
            if (file.exists()) {
                val txt = file.readText()
                if (txt.contains(LEGACY_DEMO_PREFIX)) {
                    file.delete()
                }
            }
        }
    }

    // -------------------------------------------------------------------------
    // Preferencia de sincronización API (OFF por defecto)
    // -------------------------------------------------------------------------

    fun isAutoApiSyncEnabled(context: Context): Boolean {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getBoolean(KEY_AUTO_API_SYNC, false)
    }

    fun setAutoApiSyncEnabled(context: Context, enabled: Boolean) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
            .putBoolean(KEY_AUTO_API_SYNC, enabled)
            .apply()
    }

    // -------------------------------------------------------------------------
    // Materias del usuario (CRUD local)
    // -------------------------------------------------------------------------

    fun loadSubjects(context: Context): List<SubjectItem> {
        purgeLegacyFakeCache(context)
        val file = File(context.filesDir, SUBJECTS_FILE)
        val loaded = if (!file.exists()) {
            emptyList()
        } else {
            runCatching { parseSubjectsJson(file.readText()) }.getOrDefault(emptyList())
        }
        val clean = loaded.filter {
            !it.id.startsWith(LEGACY_DEMO_PREFIX) && it.id != SubjectItem.FREE_SESSION.id
        }
        UniversitySubjects.replaceAll(clean)
        return clean
    }

    fun saveSubjects(context: Context, subjects: List<SubjectItem>) {
        synchronized(fileLock) {
            val clean = subjects.filter {
                !it.id.startsWith(LEGACY_DEMO_PREFIX) && it.id != SubjectItem.FREE_SESSION.id
            }
            val file = File(context.filesDir, SUBJECTS_FILE)
            file.writeText(serializeSubjects(clean), Charsets.UTF_8)
            UniversitySubjects.replaceAll(clean)
        }
    }

    fun upsertSubject(context: Context, subject: SubjectItem): List<SubjectItem> {
        val current = loadSubjects(context).toMutableList()
        val sanitized = subject.copy(
            id = subject.id.ifBlank { UUID.randomUUID().toString() },
            codigo = subject.codigo.trim().uppercase(Locale.ROOT).ifBlank { "MAT" },
            nombre = subject.nombre.trim().ifBlank { subject.codigo.trim() },
            folderName = SubjectItem.sanitizeFolderName(
                subject.nombre.ifBlank { subject.codigo },
                fallback = subject.codigo.ifBlank { "General" }
            )
        )
        val idx = current.indexOfFirst { it.id == sanitized.id }
        if (idx >= 0) current[idx] = sanitized else current.add(sanitized)
        saveSubjects(context, current)
        return current
    }

    fun deleteSubject(context: Context, subjectId: String): List<SubjectItem> {
        val updated = loadSubjects(context).filterNot { it.id == subjectId }
        saveSubjects(context, updated)
        return updated
    }

    fun effectiveSubjectsForPicker(context: Context): List<SubjectItem> {
        val user = loadSubjects(context)
        return user + SubjectItem.FREE_SESSION
    }

    private fun serializeSubjects(subjects: List<SubjectItem>): String {
        val arr = JSONArray()
        for (s in subjects) {
            val slotsArr = JSONArray()
            for (slot in s.schedule) {
                slotsArr.put(
                    JSONObject().apply {
                        put("isoDayOfWeek", slot.isoDayOfWeek)
                        put("startHour", slot.startHour)
                        put("startMinute", slot.startMinute)
                        put("endHour", slot.endHour)
                        put("endMinute", slot.endMinute)
                        put("aula", slot.aula)
                    }
                )
            }
            arr.put(
                JSONObject().apply {
                    put("id", s.id)
                    put("codigo", s.codigo)
                    put("nombre", s.nombre)
                    put("colorHex", s.colorHex)
                    put("folderName", s.folderName)
                    put("schedule", slotsArr)
                }
            )
        }
        return arr.toString(2)
    }

    private fun parseSubjectsJson(raw: String): List<SubjectItem> {
        val arr = JSONArray(raw)
        val out = mutableListOf<SubjectItem>()
        for (i in 0 until arr.length()) {
            val obj = arr.getJSONObject(i)
            val id = obj.optString("id")
            val nombre = obj.optString("nombre")
            val codigo = obj.optString("codigo")
            if (id.isBlank() || (nombre.isBlank() && codigo.isBlank())) continue
            val colorHex = obj.optLong("colorHex", 0xFF10B981L)
            val folderName = obj.optString("folderName")
                .ifBlank { SubjectItem.sanitizeFolderName(nombre.ifBlank { codigo }) }
            val slotsArr = obj.optJSONArray("schedule") ?: JSONArray()
            val slots = mutableListOf<ScheduleSlot>()
            for (j in 0 until slotsArr.length()) {
                val sl = slotsArr.getJSONObject(j)
                slots.add(
                    ScheduleSlot(
                        isoDayOfWeek = sl.optInt("isoDayOfWeek", 1).coerceIn(1, 7),
                        startHour = sl.optInt("startHour", 8).coerceIn(0, 23),
                        startMinute = sl.optInt("startMinute", 0).coerceIn(0, 59),
                        endHour = sl.optInt("endHour", 10).coerceIn(0, 23),
                        endMinute = sl.optInt("endMinute", 0).coerceIn(0, 59),
                        aula = sl.optString("aula", "")
                    )
                )
            }
            out.add(
                SubjectItem(
                    id = id,
                    codigo = codigo.ifBlank { "MAT" },
                    nombre = nombre.ifBlank { codigo },
                    colorHex = colorHex,
                    folderName = folderName,
                    schedule = slots
                )
            )
        }
        return out
    }

    // -------------------------------------------------------------------------
    // Sesiones y persistencia incremental de transcripciones en disco
    // -------------------------------------------------------------------------

    fun createSessionOnStart(
        context: Context,
        subject: SubjectItem,
        wavFile: File,
        txtFile: File,
        anchorsFile: File
    ): SavedLectureSession {
        runCatching {
            txtFile.parentFile?.mkdirs()
            if (!txtFile.exists()) txtFile.createNewFile()
        }
        val now = Date()
        val isoFmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).apply {
            timeZone = TimeZone.getTimeZone("UTC")
        }
        val displayFmt = SimpleDateFormat("dd MMM yyyy · HH:mm", Locale("es", "CO"))

        val session = SavedLectureSession(
            id = UUID.randomUUID().toString(),
            subjectId = subject.id,
            subjectCodigo = subject.codigo,
            subjectNombre = subject.nombre,
            subjectColorHex = subject.colorHex,
            startedAtIso = isoFmt.format(now),
            displayDate = displayFmt.format(now),
            durationSeconds = 0L,
            segmentsCount = 0,
            wavPath = wavFile.absolutePath,
            txtPath = txtFile.absolutePath,
            anchorsPath = anchorsFile.absolutePath,
            syncedToApi = false
        )

        synchronized(fileLock) {
            val all = readSessionsIndexLocked(context).toMutableList()
            all.add(0, session)
            writeSessionsIndexLocked(context, all)
        }
        return session
    }

    fun appendTranscriptLine(txtFile: File, line: String) {
        synchronized(fileLock) {
            runCatching {
                txtFile.parentFile?.mkdirs()
                FileOutputStream(txtFile, true).use { fos ->
                    fos.write("$line\n".toByteArray(Charsets.UTF_8))
                    fos.flush()
                    fos.fd.sync()
                }
            }.onFailure { err ->
                Log.e(TAG, "Error guardando línea en ${txtFile.absolutePath}: ${err.message}")
            }
        }
    }

    fun saveAnchorsFile(anchorsFile: File, anchors: List<AnchorNote>) {
        synchronized(fileLock) {
            runCatching {
                anchorsFile.parentFile?.mkdirs()
                val arr = JSONArray()
                anchors.sortedBy { it.timestamp }.forEach { a ->
                    arr.put(
                        JSONObject().apply {
                            put("id", a.id)
                            put("timestamp", a.timestamp)
                            put("tipo", a.tipo.apiValue)
                            put("texto", a.texto)
                        }
                    )
                }
                anchorsFile.writeText(arr.toString(2), Charsets.UTF_8)
            }.onFailure { err ->
                Log.e(TAG, "Error guardando anclas en ${anchorsFile.absolutePath}: ${err.message}")
            }
        }
    }

    fun updateSessionProgress(
        context: Context,
        sessionId: String,
        durationSeconds: Long,
        segmentsCount: Int,
        syncedToApi: Boolean? = null
    ) {
        synchronized(fileLock) {
            val all = readSessionsIndexLocked(context).toMutableList()
            val idx = all.indexOfFirst { it.id == sessionId }
            if (idx >= 0) {
                val cur = all[idx]
                all[idx] = cur.copy(
                    durationSeconds = durationSeconds.coerceAtLeast(cur.durationSeconds),
                    segmentsCount = segmentsCount.coerceAtLeast(0),
                    syncedToApi = syncedToApi ?: cur.syncedToApi
                )
                writeSessionsIndexLocked(context, all)
            }
        }
    }

    fun listSessions(context: Context): List<SavedLectureSession> {
        synchronized(fileLock) {
            val indexed = readSessionsIndexLocked(context).toMutableList()
            val knownTxtPaths = indexed.map { it.txtPath }.toMutableSet()
            val knownWavPaths = indexed.map { it.wavPath }.toMutableSet()

            // Descubrir archivos .txt o .wav huérfanos en Documentos/Clases para no perder nada
            val roots = listOfNotNull(
                File(
                    Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS),
                    "Clases"
                ),
                context.getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS)?.let {
                    File(it, "Clases")
                }
            ).distinctBy { it.absolutePath }

            val displayFmt = SimpleDateFormat("dd MMM yyyy · HH:mm", Locale("es", "CO"))
            val isoFmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
            }

            for (root in roots) {
                if (!root.exists()) continue
                root.walkTopDown().maxDepth(3)
                    .filter { it.isFile && it.extension.equals("txt", ignoreCase = true) }
                    .forEach { txtFile ->
                        if (txtFile.absolutePath in knownTxtPaths) return@forEach
                        val wavFile = File(txtFile.parentFile, "${txtFile.nameWithoutExtension}.wav")
                        val anchorsFile = File(txtFile.parentFile, "${txtFile.nameWithoutExtension}.anchors.json")
                        val folder = txtFile.parentFile?.name ?: "General"
                        val linesCount = runCatching {
                            txtFile.readLines(Charsets.UTF_8).count { it.isNotBlank() }
                        }.getOrDefault(0)
                        val modified = Date(txtFile.lastModified())

                        indexed.add(
                            SavedLectureSession(
                                id = "disk-${txtFile.absolutePath.hashCode()}",
                                subjectId = SubjectItem.FREE_SESSION.id,
                                subjectCodigo = folder.take(6).uppercase(Locale.ROOT),
                                subjectNombre = folder.replace('_', ' '),
                                subjectColorHex = 0xFF10B981L,
                                startedAtIso = isoFmt.format(modified),
                                displayDate = displayFmt.format(modified),
                                durationSeconds = 0L,
                                segmentsCount = linesCount,
                                wavPath = wavFile.absolutePath,
                                txtPath = txtFile.absolutePath,
                                anchorsPath = anchorsFile.absolutePath,
                                syncedToApi = false
                            )
                        )
                        knownTxtPaths.add(txtFile.absolutePath)
                        knownWavPaths.add(wavFile.absolutePath)
                    }
            }

            return indexed.sortedByDescending { it.startedAtIso }
        }
    }

    fun readSessionTranscript(session: SavedLectureSession): String {
        val txt = File(session.txtPath)
        return if (txt.exists()) {
            runCatching { txt.readText(Charsets.UTF_8) }.getOrDefault("")
        } else {
            ""
        }
    }

    fun readSessionAnchors(session: SavedLectureSession): List<AnchorNote> {
        val file = File(session.anchorsPath)
        if (!file.exists()) return emptyList()
        return runCatching {
            val arr = JSONArray(file.readText(Charsets.UTF_8))
            val out = mutableListOf<AnchorNote>()
            for (i in 0 until arr.length()) {
                val obj = arr.getJSONObject(i)
                val tipoStr = obj.optString("tipo", "nota")
                val tipo = AnchorType.entries.firstOrNull { it.apiValue == tipoStr } ?: AnchorType.NOTA
                out.add(
                    AnchorNote(
                        id = obj.optString("id", UUID.randomUUID().toString()),
                        timestamp = obj.optString("timestamp", "00:00"),
                        tipo = tipo,
                        texto = obj.optString("texto", "")
                    )
                )
            }
            out
        }.getOrDefault(emptyList())
    }

    fun deleteSession(
        context: Context,
        session: SavedLectureSession,
        deleteFiles: Boolean = true
    ) {
        synchronized(fileLock) {
            val all = readSessionsIndexLocked(context).filterNot { it.id == session.id }
            writeSessionsIndexLocked(context, all)
            if (deleteFiles) {
                runCatching { File(session.txtPath).delete() }
                runCatching { File(session.wavPath).delete() }
                runCatching { File(session.anchorsPath).delete() }
            }
        }
    }

    private fun readSessionsIndexLocked(context: Context): List<SavedLectureSession> {
        val file = File(context.filesDir, SESSIONS_FILE)
        if (!file.exists()) return emptyList()
        return runCatching {
            val arr = JSONArray(file.readText(Charsets.UTF_8))
            val out = mutableListOf<SavedLectureSession>()
            for (i in 0 until arr.length()) {
                val obj = arr.getJSONObject(i)
                out.add(
                    SavedLectureSession(
                        id = obj.optString("id"),
                        subjectId = obj.optString("subjectId"),
                        subjectCodigo = obj.optString("subjectCodigo"),
                        subjectNombre = obj.optString("subjectNombre"),
                        subjectColorHex = obj.optLong("subjectColorHex", 0xFF10B981L),
                        startedAtIso = obj.optString("startedAtIso"),
                        displayDate = obj.optString("displayDate"),
                        durationSeconds = obj.optLong("durationSeconds", 0L),
                        segmentsCount = obj.optInt("segmentsCount", 0),
                        wavPath = obj.optString("wavPath"),
                        txtPath = obj.optString("txtPath"),
                        anchorsPath = obj.optString("anchorsPath"),
                        syncedToApi = obj.optBoolean("syncedToApi", false)
                    )
                )
            }
            out
        }.getOrDefault(emptyList())
    }

    private fun writeSessionsIndexLocked(context: Context, sessions: List<SavedLectureSession>) {
        val arr = JSONArray()
        sessions.forEach { s ->
            arr.put(
                JSONObject().apply {
                    put("id", s.id)
                    put("subjectId", s.subjectId)
                    put("subjectCodigo", s.subjectCodigo)
                    put("subjectNombre", s.subjectNombre)
                    put("subjectColorHex", s.subjectColorHex)
                    put("startedAtIso", s.startedAtIso)
                    put("displayDate", s.displayDate)
                    put("durationSeconds", s.durationSeconds)
                    put("segmentsCount", s.segmentsCount)
                    put("wavPath", s.wavPath)
                    put("txtPath", s.txtPath)
                    put("anchorsPath", s.anchorsPath)
                    put("syncedToApi", s.syncedToApi)
                }
            )
        }
        File(context.filesDir, SESSIONS_FILE).writeText(arr.toString(2), Charsets.UTF_8)
    }
}
