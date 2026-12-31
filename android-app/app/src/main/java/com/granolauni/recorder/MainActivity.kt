package com.granolauni.recorder

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.HelpOutline
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.BookmarkAdd
import androidx.compose.material.icons.rounded.Book
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.CloudUpload
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.ContentPaste
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.FolderOpen
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.PriorityHigh
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.granolauni.recorder.data.LocalStudyRepository
import com.granolauni.recorder.model.AnchorNote
import com.granolauni.recorder.model.AnchorType
import com.granolauni.recorder.model.RecorderStatus
import com.granolauni.recorder.model.SavedLectureSession
import com.granolauni.recorder.model.ScheduleSlot
import com.granolauni.recorder.model.SubjectItem
import com.granolauni.recorder.model.UniversitySubjects
import com.granolauni.recorder.model.formatElapsedTimestamp
import com.granolauni.recorder.model.isoDayLabel
import com.granolauni.recorder.network.ApiSyncClient
import com.granolauni.recorder.service.RecordingTranscriptionService
import com.granolauni.recorder.whisper.ModelDownloadManager
import com.granolauni.recorder.whisper.ModelDownloadState
import com.granolauni.recorder.whisper.WhisperModelTier
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.io.File
import java.util.UUID

private val ObsidianCanvas = Color(0xFF0A0B0D)
private val ObsidianSurface = Color(0xFF0F1115)
private val ObsidianCard = Color(0xFF14171D)
private val HairlineBorder = Color(0xFF222631)
private val EmeraldAccent = Color(0xFF10B981)
private val AmberAccent = Color(0xFFF59E0B)
private val SkyAccent = Color(0xFF0EA5E9)
private val RoseAlert = Color(0xFFE11D48)
private val MutedText = Color(0xFF9CA3AF)
private val SubtleText = Color(0xFF6B7280)

private enum class AppTab(val label: String, val icon: ImageVector) {
    RECORD("Grabar", Icons.Rounded.Mic),
    LIBRARY("Grabaciones", Icons.Rounded.FolderOpen),
    SUBJECTS("Materias", Icons.Rounded.Book)
}

class MainActivity : ComponentActivity() {
    private val usbSyncTrigger = MutableStateFlow(0)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Limpiar datos falsos legacy y modelo tiny antiguo automáticamente al actualizar
        applicationContext.getExternalFilesDir("models")?.mkdirs()
        ModelDownloadManager.purgeLegacyTinyModel(applicationContext)
        LocalStudyRepository.purgeLegacyFakeCache(applicationContext)
        LocalStudyRepository.loadSubjects(applicationContext)
        RecordingTranscriptionService.refreshAutoSubject()
        RecordingTranscriptionService.updateDriveUrl(ApiSyncClient.loadDriveUrl(applicationContext))
        handleUsbPairingIntent(intent)

        setContent {
            MaterialTheme(
                colorScheme = darkColorScheme(
                    background = ObsidianCanvas,
                    surface = ObsidianCard,
                    primary = EmeraldAccent,
                    secondary = AmberAccent
                )
            ) {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = ObsidianCanvas
                ) {
                    SoftfonixApp(usbSyncTrigger)
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleUsbPairingIntent(intent)
    }

    private fun handleUsbPairingIntent(intent: Intent?) {
        val pairUrl = intent?.getStringExtra("pair_url")?.trim().orEmpty()
        val pairKey = intent?.getStringExtra("pair_key")?.trim().orEmpty()
        val pairDrive = intent?.getStringExtra("pair_drive")?.trim()
        val refreshModel = intent?.hasExtra("refresh_model") == true

        if (pairUrl.isNotBlank()) {
            val resolvedKey = pairKey.ifBlank { ApiSyncClient.loadConfig(applicationContext).second }
            ApiSyncClient.saveConfig(applicationContext, pairUrl, resolvedKey, pairDrive)
            if (pairDrive != null) {
                RecordingTranscriptionService.updateDriveUrl(pairDrive)
            }
            RecordingTranscriptionService.setStatusDetail("Servidor guardado: $pairUrl")
            usbSyncTrigger.value += 1
        } else if (refreshModel) {
            usbSyncTrigger.value += 1
        }
    }
}

@Composable
private fun SoftfonixApp(usbSyncTriggerFlow: MutableStateFlow<Int>) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val state by RecordingTranscriptionService.uiState.collectAsState()
    val usbSyncTick by usbSyncTriggerFlow.collectAsState()

    var currentTab by remember { mutableStateOf(AppTab.RECORD) }
    var userSubjects by remember { mutableStateOf(LocalStudyRepository.loadSubjects(context)) }
    var sessions by remember { mutableStateOf(LocalStudyRepository.listSessions(context)) }
    var selectedModelTier by remember { mutableStateOf(ModelDownloadManager.getSelectedTier(context)) }
    var modelAvailable by remember { mutableStateOf(ModelDownloadManager.isAnyModelAvailable(context)) }
    var activeModelLabel by remember { mutableStateOf(ModelDownloadManager.activeModelLabel(context)) }
    var downloadState by remember { mutableStateOf<ModelDownloadState>(ModelDownloadState.Idle) }
    var showSettingsDialog by remember { mutableStateOf(false) }
    var autoApiSync by remember { mutableStateOf(LocalStudyRepository.isAutoApiSyncEnabled(context)) }

    var editingSubject by remember { mutableStateOf<SubjectItem?>(null) }
    var showSubjectEditor by remember { mutableStateOf(false) }
    var openedSession by remember { mutableStateOf<SavedLectureSession?>(null) }

    val refreshLocalState = {
        userSubjects = LocalStudyRepository.loadSubjects(context)
        sessions = LocalStudyRepository.listSessions(context)
        modelAvailable = ModelDownloadManager.isAnyModelAvailable(context)
        activeModelLabel = ModelDownloadManager.activeModelLabel(context)
        selectedModelTier = ModelDownloadManager.getSelectedTier(context)
        autoApiSync = LocalStudyRepository.isAutoApiSyncEnabled(context)
        RecordingTranscriptionService.refreshAutoSubject()
    }

    LaunchedEffect(usbSyncTick) {
        ModelDownloadManager.purgeLegacyTinyModel(context)
        refreshLocalState()
    }

    LaunchedEffect(state.status, state.transcribedSegmentsCount) {
        if (state.status == RecorderStatus.SAVED_LOCAL || state.status == RecorderStatus.SYNCED) {
            sessions = LocalStudyRepository.listSessions(context)
        }
    }

    val startModelDownload: (WhisperModelTier) -> Unit = { tier ->
        scope.launch {
            ModelDownloadManager.downloadModel(context, tier).collect { ev ->
                downloadState = ev
                if (ev is ModelDownloadState.Completed) {
                    modelAvailable = ModelDownloadManager.isAnyModelAvailable(context)
                    activeModelLabel = ModelDownloadManager.activeModelLabel(context)
                    selectedModelTier = ev.tier
                }
            }
        }
    }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        if (grants[Manifest.permission.RECORD_AUDIO] == true) {
            val intent = Intent(context, RecordingTranscriptionService::class.java).apply {
                action = RecordingTranscriptionService.ACTION_START
                putExtra(RecordingTranscriptionService.EXTRA_SUBJECT_ID, state.selectedSubjectId)
                putExtra(RecordingTranscriptionService.EXTRA_DRIVE_URL, state.driveAudioUrl)
            }
            ContextCompat.startForegroundService(context, intent)
        }
    }

    val startOrStop: () -> Unit = {
        if (state.isRecording) {
            val stopIntent = Intent(context, RecordingTranscriptionService::class.java).apply {
                action = RecordingTranscriptionService.ACTION_STOP
            }
            context.startService(stopIntent)
        } else {
            val hasAudio = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.RECORD_AUDIO
            ) == PackageManager.PERMISSION_GRANTED
            if (hasAudio) {
                val startIntent = Intent(context, RecordingTranscriptionService::class.java).apply {
                    action = RecordingTranscriptionService.ACTION_START
                    putExtra(RecordingTranscriptionService.EXTRA_SUBJECT_ID, state.selectedSubjectId)
                    putExtra(RecordingTranscriptionService.EXTRA_DRIVE_URL, state.driveAudioUrl)
                }
                ContextCompat.startForegroundService(context, startIntent)
            } else {
                val perms = mutableListOf(Manifest.permission.RECORD_AUDIO)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    perms.add(Manifest.permission.POST_NOTIFICATIONS)
                }
                permissionLauncher.launch(perms.toTypedArray())
            }
        }
    }

    val statusColor = when (state.status) {
        RecorderStatus.RECORDING -> RoseAlert
        RecorderStatus.WHISPER_QUEUE -> AmberAccent
        RecorderStatus.SYNCING -> SkyAccent
        RecorderStatus.SAVED_LOCAL, RecorderStatus.SYNCED -> EmeraldAccent
        RecorderStatus.ERROR -> RoseAlert
        RecorderStatus.IDLE -> MutedText
    }

    Column(modifier = Modifier.fillMaxSize()) {
        // Header fijo
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(ObsidianSurface)
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Softfonix",
                    fontSize = 19.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Color.White
                )
                Text(
                    text = activeModelLabel?.let { "Offline · $it" }
                        ?: "100% local en tu celular",
                    fontSize = 11.sp,
                    color = MutedText,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .background(statusColor.copy(alpha = 0.14f))
                        .border(1.dp, statusColor.copy(alpha = 0.4f), RoundedCornerShape(8.dp))
                        .padding(horizontal = 8.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(
                        modifier = Modifier
                            .size(7.dp)
                            .clip(CircleShape)
                            .background(statusColor)
                    )
                    Spacer(Modifier.width(5.dp))
                    Text(
                        text = if (state.pendingWhisperChunks > 0) {
                            "${state.status.label} (${state.pendingWhisperChunks})"
                        } else {
                            state.status.label
                        },
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Medium,
                        color = Color.White
                    )
                }
                IconButton(onClick = { showSettingsDialog = true }) {
                    Icon(
                        imageVector = Icons.Rounded.Settings,
                        contentDescription = "Ajustes",
                        tint = MutedText
                    )
                }
            }
        }
        Box(modifier = Modifier.fillMaxWidth().height(1.dp).background(HairlineBorder))

        // Contenido principal por pestaña
        Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
            when (currentTab) {
                AppTab.RECORD -> RecordTab(
                    state = state,
                    pickerSubjects = userSubjects + SubjectItem.FREE_SESSION,
                    modelAvailable = modelAvailable,
                    downloadState = downloadState,
                    onDownloadTier = startModelDownload,
                    onStartOrStop = startOrStop,
                    onAddSubjectClick = {
                        editingSubject = null
                        showSubjectEditor = true
                    },
                    onOpenLibrary = {
                        sessions = LocalStudyRepository.listSessions(context)
                        currentTab = AppTab.LIBRARY
                    }
                )
                AppTab.LIBRARY -> LibraryTab(
                    sessions = sessions,
                    subjects = userSubjects,
                    onRefresh = { sessions = LocalStudyRepository.listSessions(context) },
                    onOpenSession = { openedSession = it }
                )
                AppTab.SUBJECTS -> SubjectsTab(
                    subjects = userSubjects,
                    onCreate = {
                        editingSubject = null
                        showSubjectEditor = true
                    },
                    onEdit = {
                        editingSubject = it
                        showSubjectEditor = true
                    },
                    onDelete = { subject ->
                        userSubjects = LocalStudyRepository.deleteSubject(context, subject.id)
                        RecordingTranscriptionService.refreshAutoSubject()
                    }
                )
            }
        }

        // Navegación inferior minimalista
        Box(modifier = Modifier.fillMaxWidth().height(1.dp).background(HairlineBorder))
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(ObsidianSurface)
                .padding(horizontal = 8.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.SpaceEvenly
        ) {
            AppTab.entries.forEach { tab ->
                val active = currentTab == tab
                val tint = if (active) EmeraldAccent else MutedText
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(10.dp))
                        .background(if (active) EmeraldAccent.copy(alpha = 0.1f) else Color.Transparent)
                        .clickable {
                            if (tab == AppTab.LIBRARY) {
                                sessions = LocalStudyRepository.listSessions(context)
                            }
                            currentTab = tab
                        }
                        .padding(vertical = 8.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Icon(
                        imageVector = tab.icon,
                        contentDescription = tab.label,
                        tint = tint,
                        modifier = Modifier.size(20.dp)
                    )
                    Spacer(Modifier.height(2.dp))
                    Text(
                        text = if (tab == AppTab.LIBRARY && sessions.isNotEmpty()) {
                            "${tab.label} (${sessions.size})"
                        } else {
                            tab.label
                        },
                        fontSize = 11.sp,
                        fontWeight = if (active) FontWeight.SemiBold else FontWeight.Normal,
                        color = tint
                    )
                }
            }
        }
    }

    if (showSubjectEditor) {
        SubjectEditorDialog(
            initial = editingSubject,
            onDismiss = { showSubjectEditor = false },
            onSave = { saved ->
                userSubjects = LocalStudyRepository.upsertSubject(context, saved)
                RecordingTranscriptionService.refreshAutoSubject()
                showSubjectEditor = false
            }
        )
    }

    openedSession?.let { session ->
        SessionDetailDialog(
            session = session,
            onDismiss = { openedSession = null },
            onDeleted = {
                LocalStudyRepository.deleteSession(context, session, deleteFiles = true)
                sessions = LocalStudyRepository.listSessions(context)
                openedSession = null
            },
            onSynced = {
                sessions = LocalStudyRepository.listSessions(context)
            }
        )
    }

    if (showSettingsDialog) {
        SettingsDialog(
            selectedTier = selectedModelTier,
            downloadState = downloadState,
            autoApiSync = autoApiSync,
            onSelectTier = { tier ->
                ModelDownloadManager.setSelectedTier(context, tier)
                selectedModelTier = tier
                activeModelLabel = ModelDownloadManager.activeModelLabel(context)
                modelAvailable = ModelDownloadManager.isAnyModelAvailable(context)
            },
            onDownloadTier = startModelDownload,
            onToggleAutoSync = { enabled ->
                LocalStudyRepository.setAutoApiSyncEnabled(context, enabled)
                autoApiSync = enabled
            },
            onSubjectsSynced = {
                userSubjects = LocalStudyRepository.loadSubjects(context)
                RecordingTranscriptionService.refreshAutoSubject()
            },
            onDismiss = { showSettingsDialog = false }
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun RecordTab(
    state: com.granolauni.recorder.model.RecorderUiState,
    pickerSubjects: List<SubjectItem>,
    modelAvailable: Boolean,
    downloadState: ModelDownloadState,
    onDownloadTier: (WhisperModelTier) -> Unit,
    onStartOrStop: () -> Unit,
    onAddSubjectClick: () -> Unit,
    onOpenLibrary: () -> Unit
) {
    val clipboard = LocalClipboardManager.current
    var noteText by remember { mutableStateOf("") }
    var copiedNotice by remember { mutableStateOf(false) }
    val listState = rememberLazyListState()

    LaunchedEffect(state.transcriptSegments.size) {
        if (state.transcriptSegments.isNotEmpty()) {
            listState.animateScrollToItem(state.transcriptSegments.lastIndex)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        // Banner de descarga de modelo si aún no existe
        if (!modelAvailable) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .background(ObsidianCard)
                    .border(1.dp, AmberAccent.copy(alpha = 0.45f), RoundedCornerShape(10.dp))
                    .padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                when (downloadState) {
                    is ModelDownloadState.Downloading -> {
                        Text(
                            text = String.format(
                                "Descargando %s · %d%% (%.1f / %.1f MB)",
                                downloadState.tier.fileName,
                                downloadState.percent,
                                downloadState.downloadedMb,
                                downloadState.totalMb
                            ),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Medium,
                            color = AmberAccent
                        )
                        LinearProgressIndicator(
                            progress = { downloadState.percent / 100f },
                            modifier = Modifier.fillMaxWidth(),
                            color = AmberAccent,
                            trackColor = HairlineBorder
                        )
                    }
                    is ModelDownloadState.Failed -> {
                        Text(downloadState.error, fontSize = 11.sp, color = RoseAlert)
                        OutlinedButton(
                            onClick = { onDownloadTier(downloadState.tier) },
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(8.dp)
                        ) {
                            Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Reintentar ${downloadState.tier.approxMb} MB", fontSize = 12.sp)
                        }
                    }
                    else -> {
                        Text(
                            text = "Descarga el motor de voz en español (Wi-Fi, una sola vez):",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = Color.White
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                onClick = { onDownloadTier(WhisperModelTier.BASE_Q8_0) },
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(8.dp),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = EmeraldAccent,
                                    contentColor = Color(0xFF06150F)
                                )
                            ) {
                                Text("Base Q8 (78 MB)", fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                            }
                            OutlinedButton(
                                onClick = { onDownloadTier(WhisperModelTier.SMALL_Q5_1) },
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(8.dp),
                                colors = ButtonDefaults.outlinedButtonColors(contentColor = AmberAccent)
                            ) {
                                Text("Small Q5 (181 MB)", fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                            }
                        }
                    }
                }
            }
        }

        // Selector de materias creadas por el usuario + Grabación libre + crear nueva
        FlowRow(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(7.dp),
            verticalArrangement = Arrangement.spacedBy(7.dp)
        ) {
            pickerSubjects.forEach { subject ->
                val selected = subject.id == state.selectedSubjectId
                val isAuto = subject.id == state.autoSelectedSubjectId
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(9.dp))
                        .background(if (selected) Color(0xFF1B212C) else ObsidianCard)
                        .border(
                            1.dp,
                            if (selected) Color(subject.colorHex).copy(alpha = 0.8f) else HairlineBorder,
                            RoundedCornerShape(9.dp)
                        )
                        .clickable(enabled = !state.isRecording) {
                            RecordingTranscriptionService.selectSubject(subject.id)
                        }
                        .padding(horizontal = 10.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(
                        modifier = Modifier
                            .size(7.dp)
                            .clip(CircleShape)
                            .background(Color(subject.colorHex))
                    )
                    Spacer(Modifier.width(6.dp))
                    Text(
                        text = if (isAuto) "${subject.codigo} · Hoy" else subject.nombre,
                        fontSize = 11.sp,
                        fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                        color = if (selected) Color.White else Color(0xFFD1D5DB),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
            if (!state.isRecording) {
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(9.dp))
                        .border(1.dp, EmeraldAccent.copy(alpha = 0.45f), RoundedCornerShape(9.dp))
                        .clickable { onAddSubjectClick() }
                        .padding(horizontal = 10.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Add,
                        contentDescription = null,
                        tint = EmeraldAccent,
                        modifier = Modifier.size(14.dp)
                    )
                    Spacer(Modifier.width(3.dp))
                    Text("Materia", fontSize = 11.sp, color = EmeraldAccent, fontWeight = FontWeight.Medium)
                }
            }
        }

        // Control compacto de grabación + medidor de voz VAD en vivo
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .background(ObsidianCard)
                .border(1.dp, HairlineBorder, RoundedCornerShape(12.dp))
                .padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = formatElapsedTimestamp(state.elapsedSeconds),
                    fontFamily = FontFamily.Monospace,
                    fontSize = 28.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = if (state.isRecording) Color.White else MutedText
                )
                val vadText = when {
                    !state.isRecording -> "En espera"
                    state.isTranscribingChunk -> "Transcribiendo..."
                    state.isSpeechDetected -> "Voz detectada"
                    else -> "Escuchando..."
                }
                val vadColor = when {
                    !state.isRecording -> SubtleText
                    state.isTranscribingChunk -> AmberAccent
                    state.isSpeechDetected -> EmeraldAccent
                    else -> MutedText
                }
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .background(vadColor.copy(alpha = 0.14f))
                        .padding(horizontal = 8.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(
                        modifier = Modifier
                            .size(6.dp)
                            .clip(CircleShape)
                            .background(vadColor)
                    )
                    Spacer(Modifier.width(5.dp))
                    Text(vadText, fontSize = 11.sp, color = vadColor, fontWeight = FontWeight.Medium)
                }
            }

            // Barra de nivel de micrófono
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(4.dp)
                    .clip(RoundedCornerShape(2.dp))
                    .background(Color(0xFF1F2430))
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxHeight()
                        .fillMaxWidth(if (state.isRecording) state.micLevel.coerceIn(0.02f, 1f) else 0f)
                        .background(if (state.isSpeechDetected) EmeraldAccent else SkyAccent)
                )
            }

            Text(
                text = state.statusDetail,
                fontSize = 11.sp,
                color = MutedText,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(
                    onClick = onStartOrStop,
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp),
                    shape = RoundedCornerShape(10.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (state.isRecording) RoseAlert else EmeraldAccent,
                        contentColor = if (state.isRecording) Color.White else Color(0xFF06150F)
                    )
                ) {
                    Icon(
                        imageVector = if (state.isRecording) Icons.Rounded.Stop else Icons.Rounded.Mic,
                        contentDescription = null,
                        modifier = Modifier.size(20.dp)
                    )
                    Spacer(Modifier.width(8.dp))
                    Text(
                        text = if (state.isRecording) "Detener y Guardar" else "Iniciar Grabación",
                        fontSize = 14.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                }
                if (!state.isRecording && state.status == RecorderStatus.SAVED_LOCAL) {
                    OutlinedButton(
                        onClick = onOpenLibrary,
                        modifier = Modifier.height(48.dp),
                        shape = RoundedCornerShape(10.dp)
                    ) {
                        Text("Ver", fontSize = 12.sp, color = EmeraldAccent)
                    }
                }
            }
        }

        // PANEL DE TRANSCRIPCIÓN EN TIEMPO REAL
        Column(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .background(ObsidianCard)
                .border(1.dp, HairlineBorder, RoundedCornerShape(12.dp))
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(ObsidianSurface)
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = "TRANSCRIPCIÓN EN VIVO (${state.transcriptSegments.size})",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = EmeraldAccent,
                    letterSpacing = 0.5.sp
                )
                if (state.transcriptSegments.isNotEmpty()) {
                    Row(
                        modifier = Modifier
                            .clip(RoundedCornerShape(6.dp))
                            .clickable {
                                val full = state.transcriptSegments.joinToString("\n") {
                                    "[${it.timestamp}] ${it.text}"
                                }
                                clipboard.setText(AnnotatedString(full))
                                copiedNotice = true
                            }
                            .padding(horizontal = 6.dp, vertical = 2.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.ContentCopy,
                            contentDescription = "Copiar transcripción",
                            tint = if (copiedNotice) EmeraldAccent else MutedText,
                            modifier = Modifier.size(14.dp)
                        )
                        Spacer(Modifier.width(4.dp))
                        Text(
                            text = if (copiedNotice) "Copiado" else "Copiar",
                            fontSize = 11.sp,
                            color = if (copiedNotice) EmeraldAccent else MutedText
                        )
                    }
                }
            }
            Box(modifier = Modifier.fillMaxWidth().height(1.dp).background(HairlineBorder))

            if (state.transcriptSegments.isEmpty()) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(18.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = if (state.isRecording) {
                            "Escuchando... Empieza a hablar. Cada frase se transcribirá en tiempo real aquí y se guardará automáticamente en disco."
                        } else {
                            "Pulsa \"Iniciar Grabación\" para comenzar.\nToda la transcripción aparecerá en vivo aquí y quedará guardada en tu celular."
                        },
                        fontSize = 13.sp,
                        color = SubtleText,
                        lineHeight = 19.sp
                    )
                }
            } else {
                LazyColumn(
                    state = listState,
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    items(state.transcriptSegments, key = { it.id }) { seg ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.Top
                        ) {
                            Text(
                                text = "[${seg.timestamp}]",
                                fontFamily = FontFamily.Monospace,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Medium,
                                color = EmeraldAccent,
                                modifier = Modifier.padding(top = 2.dp)
                            )
                            Spacer(Modifier.width(8.dp))
                            Text(
                                text = seg.text,
                                fontSize = 13.sp,
                                color = Color(0xFFF3F4F6),
                                lineHeight = 18.sp
                            )
                        }
                    }
                }
            }
        }

        // Barra compacta de anclas rápidas en vivo
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            IconButton(
                onClick = {
                    RecordingTranscriptionService.addAnchor(AnchorType.IMPORTANTE, noteText)
                    noteText = ""
                },
                modifier = Modifier
                    .size(44.dp)
                    .clip(RoundedCornerShape(9.dp))
                    .background(AmberAccent.copy(alpha = 0.14f))
                    .border(1.dp, AmberAccent.copy(alpha = 0.4f), RoundedCornerShape(9.dp))
            ) {
                Icon(Icons.Rounded.PriorityHigh, contentDescription = "¡Importante!", tint = AmberAccent, modifier = Modifier.size(20.dp))
            }
            IconButton(
                onClick = {
                    RecordingTranscriptionService.addAnchor(AnchorType.DUDA, noteText)
                    noteText = ""
                },
                modifier = Modifier
                    .size(44.dp)
                    .clip(RoundedCornerShape(9.dp))
                    .background(SkyAccent.copy(alpha = 0.14f))
                    .border(1.dp, SkyAccent.copy(alpha = 0.4f), RoundedCornerShape(9.dp))
            ) {
                Icon(Icons.AutoMirrored.Rounded.HelpOutline, contentDescription = "Duda", tint = SkyAccent, modifier = Modifier.size(19.dp))
            }
            OutlinedTextField(
                value = noteText,
                onValueChange = { noteText = it },
                placeholder = { Text("Nota rápida [${formatElapsedTimestamp(state.elapsedSeconds)}]", fontSize = 12.sp) },
                singleLine = true,
                modifier = Modifier.weight(1f),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = EmeraldAccent,
                    unfocusedBorderColor = HairlineBorder,
                    focusedTextColor = Color.White,
                    unfocusedTextColor = Color.White
                )
            )
            IconButton(
                onClick = {
                    if (noteText.isNotBlank()) {
                        RecordingTranscriptionService.addAnchor(AnchorType.NOTA, noteText)
                        noteText = ""
                    }
                },
                modifier = Modifier
                    .size(44.dp)
                    .clip(RoundedCornerShape(9.dp))
                    .background(Color(0xFF1D232E))
            ) {
                Icon(Icons.Rounded.BookmarkAdd, contentDescription = "Guardar ancla", tint = EmeraldAccent, modifier = Modifier.size(20.dp))
            }
        }

        if (state.anchors.isNotEmpty()) {
            val latest = state.anchors.first()
            Text(
                text = "Última ancla [${latest.timestamp}] ${latest.tipo.label}: ${latest.texto}",
                fontSize = 11.sp,
                color = AmberAccent,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun LibraryTab(
    sessions: List<SavedLectureSession>,
    subjects: List<SubjectItem>,
    onRefresh: () -> Unit,
    onOpenSession: (SavedLectureSession) -> Unit
) {
    var filterSubjectId by remember { mutableStateOf("all") }

    val filtered = remember(sessions, filterSubjectId) {
        if (filterSubjectId == "all") sessions
        else sessions.filter { it.subjectId == filterSubjectId }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                text = "Grabaciones guardadas (${filtered.size})",
                fontSize = 15.sp,
                fontWeight = FontWeight.SemiBold,
                color = Color.White
            )
            TextButton(onClick = onRefresh) {
                Text("Actualizar", fontSize = 12.sp, color = EmeraldAccent)
            }
        }

        if (subjects.isNotEmpty()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                FilterChipPill("Todas", filterSubjectId == "all") { filterSubjectId = "all" }
                subjects.forEach { s ->
                    FilterChipPill(s.codigo, filterSubjectId == s.id, Color(s.colorHex)) {
                        filterSubjectId = s.id
                    }
                }
                FilterChipPill("LIBRE", filterSubjectId == SubjectItem.FREE_SESSION.id) {
                    filterSubjectId = SubjectItem.FREE_SESSION.id
                }
            }
        }

        if (filtered.isEmpty()) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(24.dp),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = "Aún no tienes grabaciones guardadas aquí.\nCuando grabes en la pestaña \"Grabar\", cada transcripción completa aparecerá aquí de inmediato.",
                    fontSize = 13.sp,
                    color = SubtleText,
                    lineHeight = 19.sp
                )
            }
        } else {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                items(filtered, key = { it.id }) { session ->
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(ObsidianCard)
                            .border(1.dp, HairlineBorder, RoundedCornerShape(12.dp))
                            .clickable { onOpenSession(session) }
                            .padding(13.dp),
                        verticalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Box(
                                    modifier = Modifier
                                        .size(8.dp)
                                        .clip(CircleShape)
                                        .background(Color(session.subjectColorHex))
                                )
                                Spacer(Modifier.width(6.dp))
                                Text(
                                    text = session.subjectNombre,
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = Color.White
                                )
                            }
                            Text(
                                text = if (session.syncedToApi) "Sincronizado" else "Local",
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Medium,
                                color = if (session.syncedToApi) SkyAccent else EmeraldAccent
                            )
                        }
                        Text(
                            text = "${session.displayDate} · ${formatElapsedTimestamp(session.durationSeconds)} · ${session.segmentsCount} bloque(s)",
                            fontFamily = FontFamily.Monospace,
                            fontSize = 11.sp,
                            color = MutedText
                        )
                        Text(
                            text = File(session.txtPath).name,
                            fontFamily = FontFamily.Monospace,
                            fontSize = 10.sp,
                            color = SubtleText
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun FilterChipPill(
    text: String,
    selected: Boolean,
    dotColor: Color? = null,
    onClick: () -> Unit
) {
    Row(
        modifier = Modifier
            .clip(RoundedCornerShape(8.dp))
            .background(if (selected) Color(0xFF1D2430) else ObsidianCard)
            .border(1.dp, if (selected) EmeraldAccent.copy(alpha = 0.6f) else HairlineBorder, RoundedCornerShape(8.dp))
            .clickable { onClick() }
            .padding(horizontal = 10.dp, vertical = 5.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (dotColor != null) {
            Box(Modifier.size(6.dp).clip(CircleShape).background(dotColor))
            Spacer(Modifier.width(5.dp))
        }
        Text(text, fontSize = 11.sp, color = if (selected) Color.White else MutedText)
    }
}

@Composable
private fun SubjectsTab(
    subjects: List<SubjectItem>,
    onCreate: () -> Unit,
    onEdit: (SubjectItem) -> Unit,
    onDelete: (SubjectItem) -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column {
                Text(
                    text = "Mis Materias (${subjects.size})",
                    fontSize = 15.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Color.White
                )
                Text(
                    text = "Organiza tus carpetas y horarios reales",
                    fontSize = 11.sp,
                    color = MutedText
                )
            }
            Button(
                onClick = onCreate,
                shape = RoundedCornerShape(9.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = EmeraldAccent,
                    contentColor = Color(0xFF06150F)
                )
            ) {
                Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text("Crear", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
            }
        }

        if (subjects.isEmpty()) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(ObsidianCard)
                    .border(1.dp, HairlineBorder, RoundedCornerShape(12.dp))
                    .padding(20.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    text = "Aún no has creado materias.",
                    fontSize = 14.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Color.White
                )
                Text(
                    text = "Crea tus materias reales y horarios para organizar cada grabación en su propia carpeta (o usa \"Grabación libre\" sin configurar nada).",
                    fontSize = 12.sp,
                    color = MutedText,
                    lineHeight = 18.sp
                )
                OutlinedButton(onClick = onCreate, shape = RoundedCornerShape(8.dp)) {
                    Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(5.dp))
                    Text("Crear mi primera materia", fontSize = 12.sp, color = EmeraldAccent)
                }
            }
        } else {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                items(subjects, key = { it.id }) { subject ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(ObsidianCard)
                            .border(1.dp, HairlineBorder, RoundedCornerShape(12.dp))
                            .padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Box(
                            modifier = Modifier
                                .size(10.dp)
                                .clip(CircleShape)
                                .background(Color(subject.colorHex))
                        )
                        Spacer(Modifier.width(10.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "${subject.nombre} (${subject.codigo})",
                                fontSize = 13.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = Color.White
                            )
                            if (subject.schedule.isEmpty()) {
                                Text("Sin horario asignado", fontSize = 11.sp, color = SubtleText)
                            } else {
                                Text(
                                    text = subject.schedule.joinToString(" · ") {
                                        "${isoDayLabel(it.isoDayOfWeek)} ${String.format("%02d:%02d", it.startHour, it.startMinute)}–${String.format("%02d:%02d", it.endHour, it.endMinute)}"
                                    },
                                    fontFamily = FontFamily.Monospace,
                                    fontSize = 10.sp,
                                    color = MutedText
                                )
                            }
                        }
                        IconButton(onClick = { onEdit(subject) }) {
                            Icon(Icons.Rounded.Edit, contentDescription = "Editar", tint = MutedText, modifier = Modifier.size(18.dp))
                        }
                        IconButton(onClick = { onDelete(subject) }) {
                            Icon(Icons.Rounded.Delete, contentDescription = "Eliminar", tint = RoseAlert, modifier = Modifier.size(18.dp))
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SubjectEditorDialog(
    initial: SubjectItem?,
    onDismiss: () -> Unit,
    onSave: (SubjectItem) -> Unit
) {
    var nombre by remember { mutableStateOf(initial?.nombre.orEmpty()) }
    var codigo by remember { mutableStateOf(initial?.codigo.orEmpty()) }
    var colorHex by remember { mutableLongStateOf(initial?.colorHex ?: SubjectItem.PALETTE.first()) }
    var slots by remember { mutableStateOf(initial?.schedule ?: emptyList()) }
    var nextDay by remember { mutableIntStateOf(1) }
    var nextStart by remember { mutableStateOf("08:00") }
    var nextEnd by remember { mutableStateOf("10:00") }
    var nextAula by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = ObsidianCard,
        title = {
            Text(
                text = if (initial == null) "Nueva materia" else "Editar materia",
                color = Color.White,
                fontSize = 16.sp,
                fontWeight = FontWeight.SemiBold
            )
        },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedTextField(
                    value = nombre,
                    onValueChange = { nombre = it },
                    label = { Text("Nombre de la materia") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = codigo,
                    onValueChange = { codigo = it },
                    label = { Text("Código corto (ej. EST-101)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                Text("Color", fontSize = 11.sp, color = MutedText)
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    SubjectItem.PALETTE.forEach { colorVal ->
                        val selected = colorVal == colorHex
                        Box(
                            modifier = Modifier
                                .size(28.dp)
                                .clip(CircleShape)
                                .background(Color(colorVal))
                                .border(
                                    width = if (selected) 2.5.dp else 0.dp,
                                    color = if (selected) Color.White else Color.Transparent,
                                    shape = CircleShape
                                )
                                .clickable { colorHex = colorVal }
                        )
                    }
                }

                Box(modifier = Modifier.fillMaxWidth().height(1.dp).background(HairlineBorder))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Rounded.Schedule, contentDescription = null, tint = EmeraldAccent, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Horario (opcional · para autoselección)", fontSize = 11.sp, color = MutedText)
                }

                slots.forEachIndexed { idx, s ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(7.dp))
                            .background(ObsidianSurface)
                            .padding(horizontal = 8.dp, vertical = 5.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(
                            text = "${isoDayLabel(s.isoDayOfWeek)} ${String.format("%02d:%02d", s.startHour, s.startMinute)}–${String.format("%02d:%02d", s.endHour, s.endMinute)}${if (s.aula.isNotBlank()) " · ${s.aula}" else ""}",
                            fontSize = 11.sp,
                            fontFamily = FontFamily.Monospace,
                            color = Color.White
                        )
                        IconButton(
                            onClick = { slots = slots.filterIndexed { i, _ -> i != idx } },
                            modifier = Modifier.size(28.dp)
                        ) {
                            Icon(Icons.Rounded.Delete, contentDescription = "Quitar", tint = RoseAlert, modifier = Modifier.size(15.dp))
                        }
                    }
                }

                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                ) {
                    (1..7).forEach { day ->
                        FilterChipPill(isoDayLabel(day).take(3), nextDay == day) { nextDay = day }
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    OutlinedTextField(
                        value = nextStart,
                        onValueChange = { nextStart = it },
                        label = { Text("Inicio") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = nextEnd,
                        onValueChange = { nextEnd = it },
                        label = { Text("Fin") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                }
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    OutlinedTextField(
                        value = nextAula,
                        onValueChange = { nextAula = it },
                        label = { Text("Aula (opcional)") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedButton(
                        onClick = {
                            val sp = nextStart.split(":")
                            val ep = nextEnd.split(":")
                            val sh = sp.getOrNull(0)?.toIntOrNull()?.coerceIn(0, 23) ?: 8
                            val sm = sp.getOrNull(1)?.toIntOrNull()?.coerceIn(0, 59) ?: 0
                            val eh = ep.getOrNull(0)?.toIntOrNull()?.coerceIn(0, 23) ?: 10
                            val em = ep.getOrNull(1)?.toIntOrNull()?.coerceIn(0, 59) ?: 0
                            slots = slots + ScheduleSlot(nextDay, sh, sm, eh, em, nextAula.trim())
                            nextAula = ""
                        },
                        shape = RoundedCornerShape(8.dp)
                    ) {
                        Text("+ Agregar", fontSize = 11.sp, color = EmeraldAccent)
                    }
                }
            }
        },
        confirmButton = {
            TextButton(
                enabled = nombre.trim().length >= 2,
                onClick = {
                    val subject = SubjectItem(
                        id = initial?.id ?: UUID.randomUUID().toString(),
                        codigo = codigo.trim().ifBlank { nombre.trim().take(4).uppercase() },
                        nombre = nombre.trim(),
                        colorHex = colorHex,
                        folderName = SubjectItem.sanitizeFolderName(nombre.trim()),
                        schedule = slots
                    )
                    onSave(subject)
                }
            ) {
                Text("Guardar", color = EmeraldAccent, fontWeight = FontWeight.SemiBold)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancelar", color = MutedText)
            }
        }
    )
}

@Composable
private fun SessionDetailDialog(
    session: SavedLectureSession,
    onDismiss: () -> Unit,
    onDeleted: () -> Unit,
    onSynced: () -> Unit
) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val scope = rememberCoroutineScope()

    val transcript = remember(session.id) { LocalStudyRepository.readSessionTranscript(session) }
    val anchors = remember(session.id) { LocalStudyRepository.readSessionAnchors(session) }
    var search by remember { mutableStateOf("") }
    var notice by remember { mutableStateOf<String?>(null) }
    var syncing by remember { mutableStateOf(false) }

    val filteredLines = remember(transcript, search) {
        val lines = transcript.lines().filter { it.isNotBlank() }
        if (search.isBlank()) lines
        else lines.filter { it.contains(search.trim(), ignoreCase = true) }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = ObsidianCard,
        title = {
            Column {
                Text(session.subjectNombre, color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                Text(
                    text = "${session.displayDate} · ${formatElapsedTimestamp(session.durationSeconds)}",
                    fontFamily = FontFamily.Monospace,
                    fontSize = 11.sp,
                    color = MutedText
                )
            }
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(420.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedTextField(
                    value = search,
                    onValueChange = { search = it },
                    placeholder = { Text("Buscar en la transcripción...", fontSize = 12.sp) },
                    leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null, modifier = Modifier.size(16.dp)) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                if (anchors.isNotEmpty()) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(8.dp))
                            .background(AmberAccent.copy(alpha = 0.08f))
                            .border(1.dp, AmberAccent.copy(alpha = 0.3f), RoundedCornerShape(8.dp))
                            .padding(8.dp),
                        verticalArrangement = Arrangement.spacedBy(3.dp)
                    ) {
                        Text("Anclas (${anchors.size})", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = AmberAccent)
                        anchors.forEach { a: AnchorNote ->
                            Text("[${a.timestamp}] ${a.tipo.label}: ${a.texto}", fontSize = 11.sp, color = Color(0xFFF3F4F6))
                        }
                    }
                }

                Box(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(8.dp))
                        .background(ObsidianSurface)
                        .border(1.dp, HairlineBorder, RoundedCornerShape(8.dp))
                        .padding(10.dp)
                ) {
                    if (filteredLines.isEmpty()) {
                        Text(
                            text = if (transcript.isBlank()) "No se registró texto hablado en esta grabación." else "Sin coincidencias.",
                            fontSize = 12.sp,
                            color = SubtleText
                        )
                    } else {
                        LazyColumn(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            items(filteredLines) { line ->
                                Text(
                                    text = line,
                                    fontSize = 12.sp,
                                    color = Color(0xFFE5E7EB),
                                    lineHeight = 17.sp
                                )
                            }
                        }
                    }
                }

                Text(
                    text = "TXT: ${session.txtPath}\nWAV: ${session.wavPath}",
                    fontFamily = FontFamily.Monospace,
                    fontSize = 9.sp,
                    color = SubtleText,
                    lineHeight = 12.sp
                )

                if (notice != null) {
                    Text(notice!!, fontSize = 11.sp, color = EmeraldAccent)
                }

                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    OutlinedButton(
                        onClick = {
                            clipboard.setText(AnnotatedString(transcript))
                            notice = "Transcripción copiada al portapapeles."
                        },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(8.dp)
                    ) {
                        Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(14.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Copiar", fontSize = 11.sp)
                    }
                    OutlinedButton(
                        onClick = {
                            val shareIntent = Intent(Intent.ACTION_SEND).apply {
                                type = "text/plain"
                                putExtra(Intent.EXTRA_SUBJECT, "${session.subjectNombre} - ${session.displayDate}")
                                putExtra(Intent.EXTRA_TEXT, transcript.ifBlank { "(Sin texto transcrito)" })
                            }
                            context.startActivity(Intent.createChooser(shareIntent, "Compartir transcripción"))
                        },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(8.dp)
                    ) {
                        Icon(Icons.Rounded.Share, contentDescription = null, modifier = Modifier.size(14.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Compartir", fontSize = 11.sp)
                    }
                }

                OutlinedButton(
                    enabled = !syncing && transcript.isNotBlank(),
                    onClick = {
                        scope.launch {
                            syncing = true
                            val colorStr = String.format("#%06X", 0xFFFFFF and session.subjectColorHex.toInt())
                            val durationMin = ((session.durationSeconds + 59L) / 60L).toInt().coerceAtLeast(1)
                            val res = ApiSyncClient(context).ingestClass(
                                materiaId = session.subjectId,
                                materiaCodigo = session.subjectCodigo,
                                materiaNombre = session.subjectNombre,
                                materiaColorHex = colorStr,
                                duracionMinutos = durationMin,
                                transcripcionRaw = transcript,
                                notasAncla = anchors,
                                driveAudioUrl = ApiSyncClient.loadDriveUrl(context).ifBlank { null },
                                backupDir = File(session.txtPath).parentFile
                            )
                            if (res.ok) {
                                LocalStudyRepository.updateSessionProgress(
                                    context = context,
                                    sessionId = session.id,
                                    durationSeconds = session.durationSeconds,
                                    segmentsCount = session.segmentsCount,
                                    syncedToApi = true
                                )
                                onSynced()
                            }
                            notice = res.message
                            syncing = false
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(8.dp)
                ) {
                    Icon(Icons.Rounded.CloudUpload, contentDescription = null, modifier = Modifier.size(14.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(if (syncing) "Enviando..." else "Enviar a API Web (opcional)", fontSize = 11.sp)
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss) {
                Text("Cerrar", color = EmeraldAccent)
            }
        },
        dismissButton = {
            TextButton(onClick = onDeleted) {
                Text("Eliminar", color = RoseAlert)
            }
        }
    )
}

@Composable
private fun SettingsDialog(
    selectedTier: WhisperModelTier,
    downloadState: ModelDownloadState,
    autoApiSync: Boolean,
    onSelectTier: (WhisperModelTier) -> Unit,
    onDownloadTier: (WhisperModelTier) -> Unit,
    onToggleAutoSync: (Boolean) -> Unit,
    onSubjectsSynced: () -> Unit,
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val scope = rememberCoroutineScope()

    val currentCfg = remember { ApiSyncClient.loadConfig(context) }
    var baseUrl by remember { mutableStateOf(currentCfg.first) }
    var apiKey by remember { mutableStateOf(currentCfg.second) }
    var driveLink by remember { mutableStateOf(ApiSyncClient.loadDriveUrl(context)) }
    var testStatus by remember { mutableStateOf<String?>(null) }
    var testing by remember { mutableStateOf(false) }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = ObsidianCard,
        title = {
            Text("Ajustes de Softfonix", color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
        },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text("Motor de voz local (Español · 100% offline)", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = EmeraldAccent)

                WhisperModelTier.entries.forEach { tier ->
                    val available = ModelDownloadManager.isTierAvailable(context, tier)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(8.dp))
                            .background(ObsidianSurface)
                            .border(
                                1.dp,
                                if (selectedTier == tier) EmeraldAccent.copy(alpha = 0.6f) else HairlineBorder,
                                RoundedCornerShape(8.dp)
                            )
                            .clickable { onSelectTier(tier) }
                            .padding(8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        RadioButton(
                            selected = selectedTier == tier,
                            onClick = { onSelectTier(tier) },
                            colors = RadioButtonDefaults.colors(selectedColor = EmeraldAccent)
                        )
                        Column(modifier = Modifier.weight(1f)) {
                            Text(tier.label, fontSize = 11.sp, color = Color.White, fontWeight = FontWeight.Medium)
                            Text(
                                text = if (available) "Instalado en el celular" else "Pendiente de descarga (${tier.approxMb} MB)",
                                fontSize = 10.sp,
                                color = if (available) EmeraldAccent else AmberAccent
                            )
                        }
                        if (!available) {
                            IconButton(onClick = { onDownloadTier(tier) }) {
                                Icon(Icons.Rounded.Download, contentDescription = "Descargar", tint = AmberAccent, modifier = Modifier.size(18.dp))
                            }
                        } else {
                            Icon(Icons.Rounded.CheckCircle, contentDescription = null, tint = EmeraldAccent, modifier = Modifier.size(18.dp))
                        }
                    }
                }

                if (downloadState is ModelDownloadState.Downloading) {
                    Text(
                        text = String.format(
                            "Descargando %s · %d%% (%.1f / %.1f MB)",
                            downloadState.tier.fileName,
                            downloadState.percent,
                            downloadState.downloadedMb,
                            downloadState.totalMb
                        ),
                        fontSize = 11.sp,
                        color = AmberAccent
                    )
                    LinearProgressIndicator(
                        progress = { downloadState.percent / 100f },
                        modifier = Modifier.fillMaxWidth(),
                        color = AmberAccent,
                        trackColor = HairlineBorder
                    )
                }

                Box(modifier = Modifier.fillMaxWidth().height(1.dp).background(HairlineBorder))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Sincronizar con API Web al detener",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = Color.White
                        )
                        Text(
                            text = "Desactivado: todo se guarda solo en tu celular.",
                            fontSize = 10.sp,
                            color = MutedText
                        )
                    }
                    Switch(
                        checked = autoApiSync,
                        onCheckedChange = onToggleAutoSync,
                        colors = SwitchDefaults.colors(checkedTrackColor = EmeraldAccent)
                    )
                }

                if (autoApiSync) {
                    OutlinedButton(
                        onClick = {
                            val clipText = clipboard.getText()?.text.orEmpty()
                            runCatching {
                                val json = JSONObject(clipText)
                                json.optString("url").takeIf { it.isNotBlank() }?.let { baseUrl = it }
                                json.optString("apiKey").takeIf { it.isNotBlank() }?.let { apiKey = it }
                                if (json.has("driveUrl")) driveLink = json.optString("driveUrl")
                                testStatus = "JSON pegado correctamente."
                            }.onFailure {
                                testStatus = "El portapapeles no tiene un JSON válido."
                            }
                        },
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(8.dp)
                    ) {
                        Icon(Icons.Rounded.ContentPaste, contentDescription = null, modifier = Modifier.size(15.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Pegar JSON del Panel Web", fontSize = 11.sp)
                    }
                    OutlinedTextField(
                        value = baseUrl,
                        onValueChange = { baseUrl = it },
                        label = { Text("URL Backend Vercel/LAN") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = apiKey,
                        onValueChange = { apiKey = it },
                        label = { Text("Header x-app-key") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = driveLink,
                        onValueChange = { driveLink = it },
                        label = { Text("Carpeta Google Drive (opcional)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedButton(
                        enabled = !testing,
                        onClick = {
                            scope.launch {
                                testing = true
                                ApiSyncClient.saveConfig(context, baseUrl, apiKey, driveLink)
                                val client = ApiSyncClient(context)
                                val health = client.testHealth()
                                if (health.ok) {
                                    client.fetchAndCacheRemoteSubjects()
                                    onSubjectsSynced()
                                }
                                testStatus = health.message
                                testing = false
                            }
                        },
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(8.dp)
                    ) {
                        Text(if (testing) "Probando..." else "Probar conexión", fontSize = 11.sp)
                    }
                    if (testStatus != null) {
                        Text(
                            text = testStatus!!,
                            fontSize = 11.sp,
                            color = if (testStatus!!.contains("Conectado") || testStatus!!.contains("pegado")) EmeraldAccent else AmberAccent
                        )
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = {
                ApiSyncClient.saveConfig(context, baseUrl, apiKey, driveLink)
                RecordingTranscriptionService.updateDriveUrl(driveLink)
                onDismiss()
            }) {
                Text("Guardar", color = EmeraldAccent, fontWeight = FontWeight.SemiBold)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cerrar", color = MutedText)
            }
        }
    )
}
