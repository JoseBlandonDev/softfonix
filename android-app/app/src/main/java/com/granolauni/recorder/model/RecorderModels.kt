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

data class ScheduleSlot(
    /** Calendar.MONDAY..Calendar.SATURDAY (o ISO 1..7) */
    val isoDayOfWeek: Int,
    val startHour: Int,
    val startMinute: Int,
    val endHour: Int,
    val endMinute: Int,
    val aula: String
)

data class SubjectItem(
    val id: String,
    val codigo: String,
    val nombre: String,
    val colorHex: Long,
    val folderName: String,
    val schedule: List<ScheduleSlot>
)

enum class RecorderStatus(val label: String) {
    IDLE("Listo para grabar"),
    RECORDING("Grabando"),
    WHISPER_QUEUE("Cola de Whisper"),
    SYNCING("Sincronizando"),
    SYNCED("Sincronizado"),
    ERROR("Error de sincronización")
}

data class RecorderUiState(
    val status: RecorderStatus = RecorderStatus.IDLE,
    val isRecording: Boolean = false,
    val selectedSubjectId: String = UniversitySubjects.all.first().id,
    val autoSelectedSubjectId: String? = null,
    val elapsedSeconds: Long = 0L,
    val pendingWhisperChunks: Int = 0,
    val transcribedSegmentsCount: Int = 0,
    val lastWavPath: String? = null,
    val lastTranscriptPreview: String = "",
    val anchors: List<AnchorNote> = emptyList(),
    val statusDetail: String = "Preselección automática lista según horario",
    val driveAudioUrl: String = ""
)

/**
 * Las 6 materias espejo de `/supabase/seed.sql` (horario Martes–Viernes,
 * 3 clases/día de ~1:40 h con descansos de 20–30 min).
 */
object UniversitySubjects {
    val all: List<SubjectItem> = listOf(
        SubjectItem(
            id = "11111111-1111-4111-8111-111111111101",
            codigo = "MAT-101",
            nombre = "Cálculo Diferencial",
            colorHex = 0xFF0EA5E9,
            folderName = "Calculo_Diferencial",
            schedule = listOf(
                ScheduleSlot(2, 7, 0, 8, 40, "B-204"),
                ScheduleSlot(4, 7, 0, 8, 40, "B-204")
            )
        ),
        SubjectItem(
            id = "11111111-1111-4111-8111-111111111102",
            codigo = "MAT-102",
            nombre = "Álgebra Lineal",
            colorHex = 0xFF10B981,
            folderName = "Algebra_Lineal",
            schedule = listOf(
                ScheduleSlot(2, 9, 0, 10, 40, "A-108"),
                ScheduleSlot(4, 9, 0, 10, 40, "A-108")
            )
        ),
        SubjectItem(
            id = "11111111-1111-4111-8111-111111111103",
            codigo = "SIS-201",
            nombre = "Prog. Orientada a Objetos",
            colorHex = 0xFFF59E0B,
            folderName = "Programacion_OOP",
            schedule = listOf(
                ScheduleSlot(2, 11, 10, 12, 50, "Lab-302"),
                ScheduleSlot(5, 7, 0, 8, 40, "Lab-302")
            )
        ),
        SubjectItem(
            id = "11111111-1111-4111-8111-111111111104",
            codigo = "SIS-104",
            nombre = "Matemáticas Discretas",
            colorHex = 0xFF14B8A6,
            folderName = "Matematicas_Discretas",
            schedule = listOf(
                ScheduleSlot(3, 7, 0, 8, 40, "C-105"),
                ScheduleSlot(5, 9, 0, 10, 40, "C-105")
            )
        ),
        SubjectItem(
            id = "11111111-1111-4111-8111-111111111105",
            codigo = "FIS-101",
            nombre = "Física Mecánica",
            colorHex = 0xFFF97316,
            folderName = "Fisica_Mecanica",
            schedule = listOf(
                ScheduleSlot(3, 9, 0, 10, 40, "B-102"),
                ScheduleSlot(5, 11, 10, 12, 50, "Lab-Fis-1")
            )
        ),
        SubjectItem(
            id = "11111111-1111-4111-8111-111111111106",
            codigo = "SIS-205",
            nombre = "Arq. y Sistemas Operativos",
            colorHex = 0xFF3B82F6,
            folderName = "Sistemas_Operativos",
            schedule = listOf(
                ScheduleSlot(3, 11, 10, 12, 50, "C-301"),
                ScheduleSlot(4, 11, 10, 12, 50, "C-301")
            )
        )
    )

    @Volatile
    private var syncedSubjects: List<SubjectItem>? = null

    fun current(): List<SubjectItem> = syncedSubjects ?: all

    fun applyRemote(subjects: List<SubjectItem>) {
        if (subjects.isNotEmpty()) {
            syncedSubjects = subjects
        }
    }

    fun byId(id: String): SubjectItem =
        current().firstOrNull { it.id == id } ?: all.firstOrNull { it.id == id } ?: all.first()
}

object ScheduleMatcher {
    /**
     * Preselecciona automáticamente la materia según el día y hora actuales en Colombia (UTC-5),
     * dando una ventana de tolerancia de 15 min antes del inicio de clase.
     */
    fun pickSubjectForNow(subjects: List<SubjectItem> = UniversitySubjects.all): SubjectItem? {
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

        // 1. Coincidencia exacta (o 15 min antes)
        for (subject in subjects) {
            for (slot in subject.schedule) {
                if (slot.isoDayOfWeek != isoDay) continue
                val start = slot.startHour * 60 + slot.startMinute - 15
                val end = slot.endHour * 60 + slot.endMinute + 10
                if (nowMinutes in start..end) {
                    return subject
                }
            }
        }

        // 2. Próxima clase más cercana de la semana
        var best: SubjectItem? = null
        var bestDistance = Int.MAX_VALUE
        for (subject in subjects) {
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
