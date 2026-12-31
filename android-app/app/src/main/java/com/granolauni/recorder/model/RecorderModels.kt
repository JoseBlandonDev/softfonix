package com.granolauni.recorder.model

import java.util.Calendar
import java.util.TimeZone
import java.util.UUID

enum class AnchorType(val apiValue: String, val label: String) {
    IMPORTANTE("importante", "¡Importante!"),
    DUDA("duda", "Duda"),
    NOTA("nota", "Nota")
}

data class AnchorNote(
    val id: String = UUID.randomUUID().toString(),
    val timestamp: String,
    val tipo: AnchorType,
    val texto: String
)

data class TranscriptSegment(
    val id: String = UUID.randomUUID().toString(),
    val timestamp: String,
    val seconds: Long,
    val text: String
)

data class ScheduleSlot(
    /** ISO 1 = Lunes .. 7 = Domingo */
    val isoDayOfWeek: Int,
    val startHour: Int,
    val startMinute: Int,
    val endHour: Int,
    val endMinute: Int,
    val aula: String = ""
)

data class SubjectItem(
    val id: String,
    val codigo: String,
    val nombre: String,
    val colorHex: Long,
    val folderName: String,
    val schedule: List<ScheduleSlot> = emptyList()
) {
    companion object {
        val FREE_SESSION = SubjectItem(
            id = "libre",
            codigo = "LIBRE",
            nombre = "Grabación libre",
            colorHex = 0xFF10B981,
            folderName = "Grabacion_Libre",
            schedule = emptyList()
        )

        val PALETTE: List<Long> = listOf(
            0xFF10B981, // Emerald
            0xFF0EA5E9, // Sky
            0xFFF59E0B, // Amber
            0xFF14B8A6, // Teal
            0xFFF97316, // Orange
            0xFF3B82F6  // Blue
        )

        fun sanitizeFolderName(raw: String, fallback: String = "General"): String {
            val normalized = java.text.Normalizer.normalize(raw, java.text.Normalizer.Form.NFD)
                .replace(Regex("\\p{InCombiningDiacriticalMarks}+"), "")
                .replace(Regex("[^A-Za-z0-9]+"), "_")
                .trim('_')
            return normalized.ifBlank { fallback }
        }
    }
}

data class SavedLectureSession(
    val id: String,
    val subjectId: String,
    val subjectCodigo: String,
    val subjectNombre: String,
    val subjectColorHex: Long,
    val startedAtIso: String,
    val displayDate: String,
    val durationSeconds: Long,
    val segmentsCount: Int,
    val wavPath: String,
    val txtPath: String,
    val anchorsPath: String,
    val syncedToApi: Boolean = false
)

enum class RecorderStatus(val label: String) {
    IDLE("Listo para grabar"),
    RECORDING("Grabando en vivo"),
    WHISPER_QUEUE("Finalizando transcripción"),
    SAVED_LOCAL("Guardado en el celular"),
    SYNCING("Sincronizando con API"),
    SYNCED("Guardado y sincronizado"),
    ERROR("Aviso")
}

data class RecorderUiState(
    val status: RecorderStatus = RecorderStatus.IDLE,
    val isRecording: Boolean = false,
    val selectedSubjectId: String = SubjectItem.FREE_SESSION.id,
    val autoSelectedSubjectId: String? = null,
    val elapsedSeconds: Long = 0L,
    val pendingWhisperChunks: Int = 0,
    val transcribedSegmentsCount: Int = 0,
    val transcriptSegments: List<TranscriptSegment> = emptyList(),
    val micLevel: Float = 0f,
    val isSpeechDetected: Boolean = false,
    val isTranscribingChunk: Boolean = false,
    val activeSessionId: String? = null,
    val lastWavPath: String? = null,
    val lastTxtPath: String? = null,
    val lastTranscriptPreview: String = "",
    val anchors: List<AnchorNote> = emptyList(),
    val statusDetail: String = "Listo para grabar offline en el celular",
    val driveAudioUrl: String = ""
)

/**
 * Contenedor en memoria de las materias creadas por el usuario (0 materias falsas por defecto).
 */
object UniversitySubjects {
    @Volatile
    private var userSubjects: List<SubjectItem> = emptyList()

    fun current(): List<SubjectItem> = userSubjects

    fun pickerList(): List<SubjectItem> = userSubjects + SubjectItem.FREE_SESSION

    fun replaceAll(subjects: List<SubjectItem>) {
        userSubjects = subjects.filter { it.id != SubjectItem.FREE_SESSION.id }
    }

    fun byId(id: String): SubjectItem {
        if (id == SubjectItem.FREE_SESSION.id) return SubjectItem.FREE_SESSION
        return userSubjects.firstOrNull { it.id == id } ?: SubjectItem.FREE_SESSION
    }
}

object ScheduleMatcher {
    /**
     * Preselecciona automáticamente la materia del usuario según día/hora en Colombia (UTC-5),
     * con ventana de tolerancia de 15 min antes del inicio y 10 min después del cierre.
     */
    fun pickSubjectForNow(subjects: List<SubjectItem> = UniversitySubjects.current()): SubjectItem? {
        val withSchedule = subjects.filter { it.schedule.isNotEmpty() }
        if (withSchedule.isEmpty()) return null

        val cal = Calendar.getInstance(TimeZone.getTimeZone("America/Bogota"))
        val isoDay = when (cal.get(Calendar.DAY_OF_WEEK)) {
            Calendar.MONDAY -> 1
            Calendar.TUESDAY -> 2
            Calendar.WEDNESDAY -> 3
            Calendar.THURSDAY -> 4
            Calendar.FRIDAY -> 5
            Calendar.SATURDAY -> 6
            else -> 7
        }
        val nowMinutes = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)

        for (subject in withSchedule) {
            for (slot in subject.schedule) {
                if (slot.isoDayOfWeek != isoDay) continue
                val start = slot.startHour * 60 + slot.startMinute - 15
                val end = slot.endHour * 60 + slot.endMinute + 10
                if (nowMinutes in start..end) {
                    return subject
                }
            }
        }

        var best: SubjectItem? = null
        var bestDistance = Int.MAX_VALUE
        for (subject in withSchedule) {
            for (slot in subject.schedule) {
                var dayDiff = slot.isoDayOfWeek - isoDay
                val slotStart = slot.startHour * 60 + slot.startMinute
                if (dayDiff < 0 || (dayDiff == 0 && slotStart < nowMinutes)) {
                    dayDiff += 7
                }
                val distance = dayDiff * 1440 + (slotStart - nowMinutes)
                if (distance < bestDistance) {
                    bestDistance = distance
                    best = subject
                }
            }
        }
        return best
    }
}

fun isoDayLabel(isoDay: Int): String = when (isoDay) {
    1 -> "Lunes"
    2 -> "Martes"
    3 -> "Miércoles"
    4 -> "Jueves"
    5 -> "Viernes"
    6 -> "Sábado"
    7 -> "Domingo"
    else -> "Día $isoDay"
}

fun formatElapsedTimestamp(totalSeconds: Long): String {
    val safe = totalSeconds.coerceAtLeast(0)
    val hours = safe / 3600
    val minutes = (safe % 3600) / 60
    val seconds = safe % 60
    return if (hours > 0) {
        String.format("%02d:%02d:%02d", hours, minutes, seconds)
    } else {
        String.format("%02d:%02d", minutes, seconds)
    }
}
