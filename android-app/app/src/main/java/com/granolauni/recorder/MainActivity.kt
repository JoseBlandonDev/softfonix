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
import androidx.compose.material.icons.rounded.HelpOutline
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.PriorityHigh
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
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

private val ObsidianCanvas = Color(0xFF0A0B0D)
private val ObsidianCard = Color(0xFF14171D)
private val HairlineBorder = Color(0xFF222631)
private val EmeraldAccent = Color(0xFF10B981)
private val AmberAccent = Color(0xFFF59E0B)
private val RoseAlert = Color(0xFFE11D48)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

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
                    RecorderScreen()
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun RecorderScreen() {
    val context = LocalContext.current
    val state by RecordingTranscriptionService.uiState.collectAsState()
    var noteText by remember { mutableStateOf("") }
    var showConfigDialog by remember { mutableStateOf(false) }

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
            .padding(horizontal = 18.dp, vertical = 16.dp)
    ) {
        // Header + Status pill
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column {
                Text(
                    text = "AulaGranola",
                    fontSize = 20.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Color.White
                )
                Text(
                    text = "Redmi Note 12 · whisper.cpp local",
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
                        .padding(horizontal = 10.dp, vertical = 6.dp),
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

        Spacer(Modifier.height(16.dp))

        // Selector de las 6 materias con preselección automática por horario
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
            UniversitySubjects.all.forEach { subject ->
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
                        .padding(horizontal = 11.dp, vertical = 8.dp),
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

        Spacer(Modifier.height(16.dp))

        // Big Start / Stop Lecture Button + Timer Card
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(14.dp))
                .background(ObsidianCard)
                .border(1.dp, HairlineBorder, RoundedCornerShape(14.dp))
                .padding(16.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(
                text = formatElapsedTimestamp(state.elapsedSeconds),
                fontFamily = FontFamily.Monospace,
                fontSize = 36.sp,
                fontWeight = FontWeight.SemiBold,
                color = if (state.isRecording) Color.White else Color(0xFF9CA3AF)
            )
            Spacer(Modifier.height(4.dp))
            Text(
                text = state.statusDetail,
                fontSize = 11.sp,
                color = Color(0xFF9CA3AF)
            )
            Spacer(Modifier.height(14.dp))
            Button(
                onClick = startOrStop,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(60.dp),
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

        Spacer(Modifier.height(16.dp))

        // Quick Anchor Buttons + Short Text Note with [MM:SS]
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
                    .height(46.dp),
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
                    .height(46.dp),
                shape = RoundedCornerShape(10.dp),
                colors = ButtonDefaults.outlinedButtonColors(contentColor = Color(0xFF38BDF8))
            ) {
                Icon(Icons.Rounded.HelpOutline, contentDescription = null, modifier = Modifier.size(18.dp))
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

        Spacer(Modifier.height(12.dp))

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
                        .padding(horizontal = 12.dp, vertical = 10.dp),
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
        val current = ApiSyncClient.loadConfig(context)
        var baseUrl by remember { mutableStateOf(current.first) }
        var apiKey by remember { mutableStateOf(current.second) }
        var driveLink by remember { mutableStateOf(state.driveAudioUrl) }

        AlertDialog(
            onDismissRequest = { showConfigDialog = false },
            containerColor = ObsidianCard,
            title = { Text("Servidor & Google Drive", color = Color.White, fontSize = 16.sp) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = baseUrl,
                        onValueChange = { baseUrl = it },
                        label = { Text("URL Backend Vercel/Local") },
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
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    ApiSyncClient.saveConfig(context, baseUrl, apiKey)
                    RecordingTranscriptionService.updateDriveUrl(driveLink)
                    showConfigDialog = false
                }) {
                    Text("Guardar", color = EmeraldAccent)
                }
            },
            dismissButton = {
                TextButton(onClick = { showConfigDialog = false }) {
                    Text("Cancelar", color = Color(0xFF9CA3AF))
                }
            }
        )
    }
}
