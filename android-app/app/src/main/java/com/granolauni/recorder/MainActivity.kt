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
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.BookmarkAdd
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.CloudSync
import androidx.compose.material.icons.rounded.ContentPaste
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.automirrored.rounded.HelpOutline
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.PriorityHigh
import androidx.compose.material.icons.rounded.Settings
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
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.granolauni.recorder.model.AnchorType
import com.granolauni.recorder.model.RecorderStatus
import com.granolauni.recorder.model.UniversitySubjects
import com.granolauni.recorder.model.formatElapsedTimestamp
import com.granolauni.recorder.network.ApiSyncClient
import com.granolauni.recorder.service.RecordingTranscriptionService
import com.granolauni.recorder.whisper.ModelDownloadManager
import com.granolauni.recorder.whisper.ModelDownloadState
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import org.json.JSONObject

private val ObsidianCanvas = Color(0xFF0A0B0D)
private val ObsidianCard = Color(0xFF14171D)
private val HairlineBorder = Color(0xFF222631)
private val EmeraldAccent = Color(0xFF10B981)
private val AmberAccent = Color(0xFFF59E0B)
private val RoseAlert = Color(0xFFE11D48)

class MainActivity : ComponentActivity() {
    private val usbSyncTrigger = MutableStateFlow(0)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Garantizar que /sdcard/Android/data/com.softfonix.recorder/files/models exista para adb push
        applicationContext.getExternalFilesDir("models")?.mkdirs()
        ApiSyncClient.hydrateCachedSubjects(applicationContext)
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
                    RecorderScreen(usbSyncTrigger)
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
            RecordingTranscriptionService.setStatusDetail("Emparejado por USB con $pairUrl")
            usbSyncTrigger.value += 1
        } else if (refreshModel) {
            usbSyncTrigger.value += 1
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun RecorderScreen(usbSyncTriggerFlow: MutableStateFlow<Int>) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val state by RecordingTranscriptionService.uiState.collectAsState()
    val usbSyncTick by usbSyncTriggerFlow.collectAsState()

    var subjectsList by remember { mutableStateOf(UniversitySubjects.current()) }
    var noteText by remember { mutableStateOf("") }
    var showConfigDialog by remember { mutableStateOf(false) }
    var modelReady by remember { mutableStateOf(ModelDownloadManager.isModelAvailable(context)) }
    var downloadState by remember { mutableStateOf<ModelDownloadState>(ModelDownloadState.Idle) }
    var pendingOfflineCount by remember { mutableIntStateOf(0) }
    var offlineNotice by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(state.status) {
        pendingOfflineCount = ApiSyncClient.findPendingOfflineFiles(context).size
    }

    LaunchedEffect(usbSyncTick) {
        modelReady = ModelDownloadManager.isModelAvailable(context)
        val (url, _) = ApiSyncClient.loadConfig(context)
        if (url.isNotBlank() && !url.contains("10.0.2.2")) {
            val synced = ApiSyncClient(context).fetchAndCacheRemoteSubjects()
            if (synced != null) {
                subjectsList = synced
                RecordingTranscriptionService.refreshAutoSubject()
                RecordingTranscriptionService.setStatusDetail(
                    "Conectado y sincronizado (${synced.size} materias)"
                )
            }
        }
    }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        val audioGranted = grants[Manifest.permission.RECORD_AUDIO] == true
        if (audioGranted) {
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
        RecorderStatus.SYNCING -> Color(0xFF0EA5E9)
        RecorderStatus.SYNCED -> EmeraldAccent
        RecorderStatus.ERROR -> RoseAlert
        RecorderStatus.IDLE -> Color(0xFF9CA3AF)
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 18.dp, vertical = 14.dp)
    ) {
        // Header + Status pill
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column {
                Text(
                    text = "Softfonix",
                    fontSize = 20.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Color.White
                )
                Text(
                    text = "Redmi Note 14 · ARMv8.2 DotProd + Silero VAD",
                    fontSize = 12.sp,
                    color = Color(0xFF9CA3AF)
                )
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .background(statusColor.copy(alpha = 0.14f))
                        .border(1.dp, statusColor.copy(alpha = 0.4f), RoundedCornerShape(8.dp))
                        .padding(horizontal = 9.dp, vertical = 5.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(
                        modifier = Modifier
                            .size(7.dp)
                            .clip(CircleShape)
                            .background(statusColor)
                    )
                    Spacer(Modifier.width(6.dp))
                    Text(
                        text = if (state.pendingWhisperChunks > 0) {
                            "${state.status.label} (${state.pendingWhisperChunks})"
                        } else {
                            state.status.label
                        },
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Medium,
                        color = Color.White
                    )
                }
                IconButton(onClick = { showConfigDialog = true }) {
                    Icon(
                        imageVector = Icons.Rounded.Settings,
                        contentDescription = "Configurar servidor",
                        tint = Color(0xFF9CA3AF)
                    )
                }
            }
        }

        Spacer(Modifier.height(10.dp))

        // In-app Whisper Model Downloader Banner (57 MB Wi-Fi)
        if (!modelReady) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .background(ObsidianCard)
                    .border(1.dp, AmberAccent.copy(alpha = 0.4f), RoundedCornerShape(10.dp))
                    .padding(12.dp)
            ) {
                when (val ds = downloadState) {
                    is ModelDownloadState.Downloading -> {
                        Text(
                            text = String.format(
                                "Descargando ggml-base-q5_1.bin · %d%% (%.1f / %.1f MB)",
                                ds.percent,
                                ds.downloadedMb,
                                ds.totalMb
                            ),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Medium,
                            color = AmberAccent
                        )
                        Spacer(Modifier.height(6.dp))
                        LinearProgressIndicator(
                            progress = { ds.percent / 100f },
                            modifier = Modifier.fillMaxWidth(),
                            color = AmberAccent,
                            trackColor = HairlineBorder
                        )
                    }
                    is ModelDownloadState.Failed -> {
                        Text(text = ds.error, fontSize = 11.sp, color = RoseAlert)
                        Spacer(Modifier.height(6.dp))
                        OutlinedButton(
                            onClick = {
                                scope.launch {
                                    ModelDownloadManager.downloadModel(context).collect { ev ->
                                        downloadState = ev
                                        if (ev is ModelDownloadState.Completed) modelReady = true
                                    }
                                }
                            },
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(8.dp)
                        ) {
                            Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Reintentar descarga Whisper Español (57 MB)", fontSize = 12.sp)
                        }
                    }
                    else -> {
                        Button(
                            onClick = {
                                scope.launch {
                                    ModelDownloadManager.downloadModel(context).collect { ev ->
                                        downloadState = ev
                                        if (ev is ModelDownloadState.Completed) modelReady = true
                                    }
                                }
                            },
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(8.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = AmberAccent.copy(alpha = 0.2f),
                                contentColor = AmberAccent
                            )
                        ) {
                            Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Descargar modelo Whisper Español (57 MB)", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            }
            Spacer(Modifier.height(10.dp))
        } else {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(8.dp))
                    .background(EmeraldAccent.copy(alpha = 0.1f))
                    .border(1.dp, EmeraldAccent.copy(alpha = 0.3f), RoundedCornerShape(8.dp))
                    .padding(horizontal = 10.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    imageVector = Icons.Rounded.CheckCircle,
                    contentDescription = null,
                    tint = EmeraldAccent,
                    modifier = Modifier.size(15.dp)
                )
                Spacer(Modifier.width(6.dp))
                Text(
                    text = "Whisper C++ ARM64 + Silero VAD listos (100% offline)",
                    fontSize = 11.sp,
                    color = EmeraldAccent,
                    fontWeight = FontWeight.Medium
                )
            }
            Spacer(Modifier.height(10.dp))
        }

        // Offline Retry Queue Button
        if (pendingOfflineCount > 0 && !state.isRecording) {
            OutlinedButton(
                onClick = {
                    scope.launch {
                        offlineNotice = "Reintentando envío..."
                        val (sent, total) = ApiSyncClient(context).retryPendingOfflinePayloads()
                        pendingOfflineCount = ApiSyncClient.findPendingOfflineFiles(context).size
                        offlineNotice = "Sincronizadas $sent de $total clase(s) pendientes."
                    }
                },
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(8.dp),
                colors = ButtonDefaults.outlinedButtonColors(contentColor = Color(0xFF38BDF8))
            ) {
                Icon(Icons.Rounded.CloudSync, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text("Reintentar $pendingOfflineCount clase(s) offline", fontSize = 12.sp)
            }
            if (offlineNotice != null) {
                Text(
                    text = offlineNotice!!,
                    fontSize = 11.sp,
                    color = Color(0xFF9CA3AF),
                    modifier = Modifier.padding(top = 4.dp)
                )
            }
            Spacer(Modifier.height(10.dp))
        }

        // Subject selector with auto-selection
        Text(
            text = "MATERIA (PRESELECCIÓN AUTOMÁTICA)",
            fontSize = 11.sp,
            fontWeight = FontWeight.SemiBold,
            color = Color(0xFF6B7280),
            letterSpacing = 0.6.sp
        )
        Spacer(Modifier.height(8.dp))

        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            subjectsList.forEach { subject ->
                val selected = subject.id == state.selectedSubjectId
                val isAuto = subject.id == state.autoSelectedSubjectId
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .background(if (selected) Color(0xFF1E2532) else ObsidianCard)
                        .border(
                            width = 1.dp,
                            color = if (selected) Color(subject.colorHex).copy(alpha = 0.7f) else HairlineBorder,
                            shape = RoundedCornerShape(10.dp)
                        )
                        .clickable(enabled = !state.isRecording) {
                            RecordingTranscriptionService.selectSubject(subject.id)
                        }
                        .padding(horizontal = 11.dp, vertical = 7.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(
                        modifier = Modifier
                            .size(8.dp)
                            .clip(CircleShape)
                            .background(Color(subject.colorHex))
                    )
                    Spacer(Modifier.width(7.dp))
                    Text(
                        text = if (isAuto) "${subject.codigo} · Hoy" else subject.codigo,
                        fontSize = 12.sp,
                        fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                        color = if (selected) Color.White else Color(0xFFD1D5DB)
                    )
                }
            }
        }

        Spacer(Modifier.height(14.dp))

        // Big Start / Stop Lecture Button + Timer
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(14.dp))
                .background(ObsidianCard)
                .border(1.dp, HairlineBorder, RoundedCornerShape(14.dp))
                .padding(14.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(
                text = formatElapsedTimestamp(state.elapsedSeconds),
                fontFamily = FontFamily.Monospace,
                fontSize = 34.sp,
                fontWeight = FontWeight.SemiBold,
                color = if (state.isRecording) Color.White else Color(0xFF9CA3AF)
            )
            Spacer(Modifier.height(3.dp))
            Text(
                text = state.statusDetail,
                fontSize = 11.sp,
                color = Color(0xFF9CA3AF)
            )
            Spacer(Modifier.height(12.dp))
            Button(
                onClick = startOrStop,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(56.dp),
                shape = RoundedCornerShape(12.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = if (state.isRecording) RoseAlert else EmeraldAccent,
                    contentColor = Color.White
                )
            ) {
                Icon(
                    imageVector = if (state.isRecording) Icons.Rounded.Stop else Icons.Rounded.Mic,
                    contentDescription = null,
                    modifier = Modifier.size(22.dp)
                )
                Spacer(Modifier.width(10.dp))
                Text(
                    text = if (state.isRecording) "Detener y Sincronizar Clase" else "Iniciar Clase",
                    fontSize = 16.sp,
                    fontWeight = FontWeight.SemiBold
                )
            }
        }

        Spacer(Modifier.height(14.dp))

        // Quick Anchor Buttons
        Text(
            text = "ANCLAS EN VIVO [${formatElapsedTimestamp(state.elapsedSeconds)}]",
            fontSize = 11.sp,
            fontWeight = FontWeight.SemiBold,
            color = Color(0xFF6B7280),
            letterSpacing = 0.6.sp
        )
        Spacer(Modifier.height(8.dp))

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            OutlinedButton(
                onClick = {
                    RecordingTranscriptionService.addAnchor(AnchorType.IMPORTANTE, noteText)
                    noteText = ""
                },
                modifier = Modifier
                    .weight(1f)
                    .height(44.dp),
                shape = RoundedCornerShape(10.dp),
                colors = ButtonDefaults.outlinedButtonColors(contentColor = AmberAccent)
            ) {
                Icon(Icons.Rounded.PriorityHigh, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text("¡Importante!", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
            }

            OutlinedButton(
                onClick = {
                    RecordingTranscriptionService.addAnchor(AnchorType.DUDA, noteText)
                    noteText = ""
                },
                modifier = Modifier
                    .weight(1f)
                    .height(44.dp),
                shape = RoundedCornerShape(10.dp),
                colors = ButtonDefaults.outlinedButtonColors(contentColor = Color(0xFF38BDF8))
            ) {
                Icon(Icons.AutoMirrored.Rounded.HelpOutline, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text("Duda", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
            }
        }

        Spacer(Modifier.height(8.dp))

        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            OutlinedTextField(
                value = noteText,
                onValueChange = { noteText = it },
                placeholder = {
                    Text("Apunte breve (ej. Fijo en parcial...)", fontSize = 13.sp)
                },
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
                    .size(48.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(Color(0xFF1F2633))
            ) {
                Icon(
                    imageVector = Icons.Rounded.BookmarkAdd,
                    contentDescription = "Guardar nota ancla",
                    tint = EmeraldAccent
                )
            }
        }

        Spacer(Modifier.height(10.dp))

        // Live Anchors Feed
        LazyColumn(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            items(state.anchors, key = { it.id }) { anchor ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(ObsidianCard)
                        .border(1.dp, HairlineBorder, RoundedCornerShape(10.dp))
                        .padding(horizontal = 12.dp, vertical = 9.dp),
                    verticalAlignment = Alignment.Top
                ) {
                    Text(
                        text = "[${anchor.timestamp}]",
                        fontFamily = FontFamily.Monospace,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Medium,
                        color = AmberAccent
                    )
                    Spacer(Modifier.width(8.dp))
                    Column {
                        Text(
                            text = anchor.tipo.label.uppercase(),
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF9CA3AF)
                        )
                        Text(
                            text = anchor.texto,
                            fontSize = 13.sp,
                            color = Color(0xFFF3F4F6)
                        )
                    }
                }
            }
        }
    }

    if (showConfigDialog) {
        val clipboard = LocalClipboardManager.current
        val current = ApiSyncClient.loadConfig(context)
        var baseUrl by remember { mutableStateOf(current.first) }
        var apiKey by remember { mutableStateOf(current.second) }
        var driveLink by remember { mutableStateOf(ApiSyncClient.loadDriveUrl(context)) }
        var testStatus by remember { mutableStateOf<String?>(null) }
        var testing by remember { mutableStateOf(false) }

        AlertDialog(
            onDismissRequest = { showConfigDialog = false },
            containerColor = ObsidianCard,
            title = { Text("Servidor & Emparejamiento", color = Color.White, fontSize = 16.sp) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedButton(
                        onClick = {
                            val clipText = clipboard.getText()?.text.orEmpty()
                            runCatching {
                                val json = JSONObject(clipText)
                                json.optString("url").takeIf { it.isNotBlank() }?.let { baseUrl = it }
                                json.optString("apiKey").takeIf { it.isNotBlank() }?.let { apiKey = it }
                                if (json.has("driveUrl")) driveLink = json.optString("driveUrl")
                                testStatus = "JSON pegado desde /celular."
                            }.onFailure {
                                testStatus = "El portapapeles no contiene un JSON válido de /celular."
                            }
                        },
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(8.dp)
                    ) {
                        Icon(Icons.Rounded.ContentPaste, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Pegar JSON del Panel Web", fontSize = 12.sp)
                    }
                    OutlinedTextField(
                        value = baseUrl,
                        onValueChange = { baseUrl = it },
                        label = { Text("URL Backend Vercel/LAN") },
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = apiKey,
                        onValueChange = { apiKey = it },
                        label = { Text("Header x-app-key") },
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = driveLink,
                        onValueChange = { driveLink = it },
                        label = { Text("Carpeta/URL Drive de referencia") },
                        singleLine = true
                    )
                    OutlinedButton(
                        enabled = !testing,
                        onClick = {
                            scope.launch {
                                testing = true
                                ApiSyncClient.saveConfig(context, baseUrl, apiKey, driveLink)
                                val client = ApiSyncClient(context)
                                val health = client.testHealth()
                                val synced = if (health.ok) client.fetchAndCacheRemoteSubjects() else null
                                if (synced != null) {
                                    subjectsList = synced
                                    RecordingTranscriptionService.refreshAutoSubject()
                                }
                                testStatus = if (synced != null) {
                                    "${health.message} (Horarios actualizados)"
                                } else {
                                    health.message
                                }
                                testing = false
                            }
                        },
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(8.dp)
                    ) {
                        Text(
                            if (testing) "Probando..." else "Probar conexión y sincronizar materias",
                            fontSize = 12.sp
                        )
                    }
                    if (testStatus != null) {
                        Text(
                            text = testStatus!!,
                            fontSize = 11.sp,
                            color = if (testStatus!!.contains("Conectado") || testStatus!!.contains("pegado")) {
                                EmeraldAccent
                            } else {
                                AmberAccent
                            }
                        )
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    ApiSyncClient.saveConfig(context, baseUrl, apiKey, driveLink)
                    RecordingTranscriptionService.updateDriveUrl(driveLink)
                    showConfigDialog = false
                }) {
                    Text("Guardar", color = EmeraldAccent)
                }
            },
            dismissButton = {
                TextButton(onClick = { showConfigDialog = false }) {
                    Text("Cerrar", color = Color(0xFF9CA3AF))
                }
            }
        )
    }
}
