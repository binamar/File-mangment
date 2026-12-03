package com.smartfm.app.ui

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.smartfm.app.model.*
import java.text.DecimalFormat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID

private enum class AppTab(val title: String) {
    BROWSER("الملفات"),
    RULES("منشئ القواعد"),
    UNDO("سجل التراجع"),
    SETTINGS("الإعدادات")
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SmartFmApp(viewModel: SmartFmViewModel) {
    val context = LocalContext.current
    val state by viewModel.uiState.collectAsState()
    val strategy by viewModel.duplicateStrategy.collectAsState()
    var activeTab by remember { mutableStateOf(AppTab.BROWSER) }
    var pendingMoveTargetPicker by remember { mutableStateOf(false) }

    val safRootPicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocumentTree()) { uri ->
        if (uri != null) {
            val flags = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
            runCatching { context.contentResolver.takePersistableUriPermission(uri, flags) }
            viewModel.onSafTreeSelected(uri)
        }
    }

    val moveTargetPicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocumentTree()) { uri ->
        if (uri != null && pendingMoveTargetPicker) {
            pendingMoveTargetPicker = false
            viewModel.requestDryRun(FileActionType.MOVE, uri)
        }
    }

    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
        MaterialTheme {
            Scaffold(
                topBar = {
                    TopAppBar(
                        title = {
                            Column {
                                Text("SmartFM", fontWeight = FontWeight.Bold)
                                Text(
                                    text = "${state.evaluation.matchedFiles.size} ملف مطابق · ${formatBytes(state.evaluation.matchedFiles.sumOf { it.sizeBytes })}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        },
                        actions = {
                            if (state.undoBatches.isNotEmpty()) {
                                TextButton(onClick = { viewModel.undoLastBatch() }) {
                                    Icon(Icons.Outlined.Undo, contentDescription = null)
                                    Spacer(Modifier.width(4.dp))
                                    Text("تراجع")
                                }
                            }
                            FilledTonalButton(onClick = { safRootPicker.launch(null) }) {
                                Icon(Icons.Outlined.FolderOpen, contentDescription = null)
                                Spacer(Modifier.width(6.dp))
                                Text(if (state.rootUri == null) "اختر مجلداً" else "تغيير")
                            }
                        }
                    )
                },
                bottomBar = {
                    NavigationBar {
                        AppTab.entries.forEach { tab ->
                            NavigationBarItem(
                                selected = activeTab == tab,
                                onClick = { activeTab = tab },
                                icon = {
                                    Icon(
                                        when (tab) {
                                            AppTab.BROWSER -> Icons.Outlined.Folder
                                            AppTab.RULES -> Icons.Outlined.FilterAlt
                                            AppTab.UNDO -> Icons.Outlined.History
                                            AppTab.SETTINGS -> Icons.Outlined.Settings
                                        },
                                        contentDescription = tab.title
                                    )
                                },
                                label = { Text(tab.title, maxLines = 1, overflow = TextOverflow.Ellipsis) }
                            )
                        }
                    }
                }
            ) { padding ->
                Box(modifier = Modifier.padding(padding).fillMaxSize()) {
                    when (activeTab) {
                        AppTab.BROWSER -> BrowserScreen(
                            state = state,
                            onPickFolder = { safRootPicker.launch(null) },
                            onToggleSelect = viewModel::toggleSelection,
                            onSelectAll = viewModel::selectAllMatched,
                            onClearSelect = viewModel::clearSelection,
                            onOpenFile = viewModel::openFile,
                            onAction = { action ->
                                if (action == FileActionType.MOVE) {
                                    pendingMoveTargetPicker = true
                                    moveTargetPicker.launch(null)
                                } else {
                                    viewModel.requestDryRun(action)
                                }
                            }
                        )

                        AppTab.RULES -> RuleBuilderScreen(
                            state = state,
                            onCombinatorChange = viewModel::setCombinator,
                            onAddRule = viewModel::addOrUpdateRule,
                            onRemoveRule = viewModel::removeRule,
                            onClearRules = viewModel::clearRules,
                            onApplyPreset = viewModel::applyPreset,
                            onSavePreset = viewModel::savePreset
                        )

                        AppTab.UNDO -> UndoHistoryScreen(
                            batches = state.undoBatches,
                            onUndoLast = viewModel::undoLastBatch
                        )

                        AppTab.SETTINGS -> SettingsScreen(
                            currentStrategy = strategy,
                            onSelectStrategy = viewModel::setDuplicateStrategy
                        )
                    }
                }
            }

            state.pendingDryRun?.let { report ->
                DryRunPreviewDialog(
                    report = report,
                    onDismiss = viewModel::dismissDryRun,
                    onConfirm = { viewModel.confirmDryRunExecution() }
                )
            }
        }
    }
}

@Composable
private fun BrowserScreen(
    state: SmartFmUiState,
    onPickFolder: () -> Unit,
    onToggleSelect: (String) -> Unit,
    onSelectAll: () -> Unit,
    onClearSelect: () -> Unit,
    onOpenFile: (FileEntry) -> Unit,
    onAction: (FileActionType) -> Unit
) {
    Column(modifier = Modifier.fillMaxSize().padding(16.dp)) {
        if (state.rootUri == null) {
            ElevatedCard(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("اختر مجلد التخزين عبر SAF", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                    Text(
                        "يعمل التطبيق عبر Storage Access Framework افتراضياً دون طلب صلاحية الوصول الكامل، ويُنشئ مجلداً مخفياً (.smartfm_vault) للسلة وسجل التراجع.",
                        style = MaterialTheme.typography.bodyMedium
                    )
                    Button(onClick = onPickFolder) {
                        Text("منح صلاحية مجلد (OpenDocumentTree)")
                    }
                }
            }
            return
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "المرشح السريع: ${state.evaluation.metadataCandidateCount} · المحسوب بالـ Hash: ${state.evaluation.hashedFilesCount} · ${state.evaluation.elapsedMs}ms",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.weight(1f)
            )
            TextButton(onClick = if (state.selectedUris.isEmpty()) onSelectAll else onClearSelect) {
                Text(if (state.selectedUris.isEmpty()) "تحديد الكل" else "إلغاء (${state.selectedUris.size})")
            }
        }

        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(vertical = 8.dp)) {
            item {
                OutlinedButton(onClick = { onAction(FileActionType.MOVE) }, enabled = state.evaluation.matchedFiles.isNotEmpty()) {
                    Text("نقل")
                }
            }
            item {
                OutlinedButton(onClick = { onAction(FileActionType.QUARANTINE) }, enabled = state.evaluation.matchedFiles.isNotEmpty()) {
                    Text("عزل مؤقت")
                }
            }
            item {
                Button(
                    onClick = { onAction(FileActionType.TRASH) },
                    enabled = state.evaluation.matchedFiles.isNotEmpty(),
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error)
                ) {
                    Text("سلة داخلية")
                }
            }
        }

        if (state.isScanning) {
            LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
        }

        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.weight(1f)) {
            items(state.evaluation.matchedFiles, key = { it.uri }) { file ->
                val selected = file.uri in state.selectedUris
                OutlinedCard(
                    modifier = Modifier.fillMaxWidth().clickable { onToggleSelect(file.uri) }
                ) {
                    Row(
                        modifier = Modifier.padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Checkbox(checked = selected, onCheckedChange = { onToggleSelect(file.uri) })
                        Column(modifier = Modifier.weight(1f)) {
                            Text(file.name, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text(
                                "${file.category.labelAr} · ${formatBytes(file.sizeBytes)} · ${formatDate(file.modifiedAtMs)}",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        IconButton(onClick = { onOpenFile(file) }) {
                            Icon(Icons.Outlined.OpenInNew, contentDescription = "عرض")
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun RuleBuilderScreen(
    state: SmartFmUiState,
    onCombinatorChange: (LogicalCombinator) -> Unit,
    onAddRule: (FilterRule) -> Unit,
    onRemoveRule: (String) -> Unit,
    onClearRules: () -> Unit,
    onApplyPreset: (FilterPreset) -> Unit,
    onSavePreset: (FilterPreset) -> Unit
) {
    var selectedField by remember { mutableStateOf(FilterField.SIZE) }
    var selectedOperator by remember { mutableStateOf(FilterOperator.GREATER_THAN) }
    var valueText by remember { mutableStateOf("200MB") }
    var secondaryText by remember { mutableStateOf("") }
    var presetNameInput by remember { mutableStateOf("") }

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text("القوالب الجاهزة (JSON Presets)", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
            Spacer(Modifier.height(6.dp))
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(state.presets, key = { it.id }) { preset ->
                    FilterChip(
                        selected = false,
                        onClick = { onApplyPreset(preset) },
                        label = { Text(preset.name) }
                    )
                }
            }
        }

        item {
            OutlinedCard(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("إضافة شرط جديد", fontWeight = FontWeight.SemiBold)

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        LogicalCombinator.entries.forEach { comb ->
                            FilterChip(
                                selected = state.query.combinator == comb,
                                onClick = { onCombinatorChange(comb) },
                                label = { Text(comb.name) }
                            )
                        }
                    }

                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        items(FilterField.entries) { field ->
                            FilterChip(
                                selected = selectedField == field,
                                onClick = {
                                    selectedField = field
                                    selectedOperator = defaultOperatorFor(field)
                                },
                                label = { Text(field.labelAr) }
                            )
                        }
                    }

                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        items(operatorsForField(selectedField)) { op ->
                            FilterChip(
                                selected = selectedOperator == op,
                                onClick = { selectedOperator = op },
                                label = { Text(op.labelAr) }
                            )
                        }
                    }

                    if (selectedField != FilterField.DUPLICATE) {
                        OutlinedTextField(
                            value = valueText,
                            onValueChange = { valueText = it },
                            label = { Text("القيمة") },
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true
                        )
                    }

                    if (selectedOperator == FilterOperator.BETWEEN) {
                        OutlinedTextField(
                            value = secondaryText,
                            onValueChange = { secondaryText = it },
                            label = { Text("إلى تاريخ (YYYY-MM-DD)") },
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true
                        )
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = {
                            onAddRule(
                                FilterRule(
                                    id = UUID.randomUUID().toString(),
                                    field = selectedField,
                                    operator = selectedOperator,
                                    value = valueText,
                                    secondaryValue = secondaryText
                                )
                            )
                        }) {
                            Text("إضافة الشرط")
                        }
                        if (state.query.rules.isNotEmpty()) {
                            TextButton(onClick = onClearRules) { Text("مسح الكل") }
                        }
                    }
                }
            }
        }

        items(state.query.rules, key = { it.id }) { rule ->
            OutlinedCard(modifier = Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier.padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("${rule.field.labelAr} · ${rule.operator.labelAr}", fontWeight = FontWeight.Medium)
                        if (rule.value.isNotBlank()) {
                            Text(
                                if (rule.secondaryValue.isNotBlank()) "${rule.value} ← ${rule.secondaryValue}" else rule.value,
                                style = MaterialTheme.typography.bodySmall
                            )
                        }
                    }
                    IconButton(onClick = { onRemoveRule(rule.id) }) {
                        Icon(Icons.Outlined.Delete, contentDescription = "حذف الشرط")
                    }
                }
            }
        }

        if (state.query.rules.isNotEmpty()) {
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(
                        value = presetNameInput,
                        onValueChange = { presetNameInput = it },
                        label = { Text("اسم القالب للحفظ") },
                        modifier = Modifier.weight(1f),
                        singleLine = true
                    )
                    Button(
                        enabled = presetNameInput.isNotBlank(),
                        onClick = {
                            onSavePreset(
                                FilterPreset(
                                    id = UUID.randomUUID().toString(),
                                    name = presetNameInput.trim(),
                                    description = "قالب مخصص (${state.query.rules.size} شروط)",
                                    query = state.query
                                )
                            )
                            presetNameInput = ""
                        }
                    ) {
                        Text("حفظ")
                    }
                }
            }
        }
    }
}

@Composable
private fun DryRunPreviewDialog(
    report: DryRunReport,
    onDismiss: () -> Unit,
    onConfirm: () -> Unit
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("معاينة قبل التنفيذ (Dry Run)") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    "الإجراء: ${report.action.labelAr} · العدد: ${report.totalCount} · الحجم الإجمالي: ${formatBytes(report.totalBytes)}",
                    fontWeight = FontWeight.SemiBold
                )
                LazyColumn(modifier = Modifier.heightIn(max = 260.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(report.items) { item ->
                        Text(
                            "• ${item.file.name} ← ${item.destinationLabel}/${item.resolvedTargetName}",
                            style = MaterialTheme.typography.bodySmall,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }
        },
        confirmButton = {
            Button(onClick = onConfirm) { Text("تأكيد التنفيذ") }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("إلغاء") }
        }
    )
}

@Composable
private fun UndoHistoryScreen(
    batches: List<UndoBatch>,
    onUndoLast: () -> Unit
) {
    Column(modifier = Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text("سجل التراجع (undo_log.json)", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
            Button(onClick = onUndoLast, enabled = batches.isNotEmpty()) {
                Text("تراجع عن آخر عملية")
            }
        }

        if (batches.isEmpty()) {
            Text("لا توجد عمليات مسجلة بعد.", color = MaterialTheme.colorScheme.onSurfaceVariant)
        } else {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(batches.reversed(), key = { it.batchId }) { batch ->
                    OutlinedCard(modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text("${batch.action.labelAr} · ${batch.items.size} ملف", fontWeight = FontWeight.SemiBold)
                            Text(formatDate(batch.timestampMs), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            batch.items.take(3).forEach { item ->
                                Text("${item.originalName} ← ${item.targetName}", style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SettingsScreen(
    currentStrategy: DuplicateStrategy,
    onSelectStrategy: (DuplicateStrategy) -> Unit
) {
    val context = LocalContext.current
    val hasAllFilesAccess = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        Environment.isExternalStorageManager()
    } else false

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text("استراتيجية كشف الملفات المكررة (DataStore)", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
            Text(
                "تُطبَّق الاستراتيجية المختارة فوراً على محرك الفلترة عند وجود شرط تكرار.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }

        items(DuplicateStrategy.entries) { strategy ->
            OutlinedCard(
                modifier = Modifier.fillMaxWidth().clickable { onSelectStrategy(strategy) }
            ) {
                Row(modifier = Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    RadioButton(
                        selected = currentStrategy == strategy,
                        onClick = { onSelectStrategy(strategy) }
                    )
                    Spacer(Modifier.width(8.dp))
                    Column {
                        Text(strategy.labelAr, fontWeight = FontWeight.Medium)
                        Text(strategy.descriptionAr, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }

        item {
            OutlinedCard(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("صلاحيات التخزين: SAF مقابل MANAGE_EXTERNAL_STORAGE", fontWeight = FontWeight.SemiBold)
                    Text(
                        "يستخدم التطبيق SAF افتراضياً لأنه آمن ومتوافق مع سياسات متجر Google Play ولا يحتاج صلاحيات خطرة. تلزم MANAGE_EXTERNAL_STORAGE فقط إذا أردت مسح جذر الذاكرة بالكامل دفعة واحدة أو الوصول المباشر لمسارات نظام مقيدة عبر java.io.File.",
                        style = MaterialTheme.typography.bodySmall
                    )
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                        OutlinedButton(onClick = {
                            val intent = Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION).apply {
                                data = Uri.parse("package:${context.packageName}")
                            }
                            context.startActivity(intent)
                        }) {
                            Text(if (hasAllFilesAccess) "صلاحية الوصول الشامل مفعّلة" else "طلب MANAGE_EXTERNAL_STORAGE (اختياري)")
                        }
                    }
                }
            }
        }
    }
}

private fun operatorsForField(field: FilterField): List<FilterOperator> = when (field) {
    FilterField.SIZE -> listOf(FilterOperator.GREATER_THAN, FilterOperator.LESS_THAN)
    FilterField.MODIFIED_DATE, FilterField.CREATED_DATE, FilterField.ACCESSED_DATE ->
        listOf(FilterOperator.OLDER_THAN_DAYS, FilterOperator.BEFORE, FilterOperator.AFTER, FilterOperator.BETWEEN)
    FilterField.EXTENSION, FilterField.CATEGORY -> listOf(FilterOperator.IN, FilterOperator.NOT_IN)
    FilterField.NAME, FilterField.PATH -> listOf(FilterOperator.CONTAINS, FilterOperator.STARTS_WITH, FilterOperator.REGEX, FilterOperator.NOT_IN)
    FilterField.DUPLICATE -> listOf(FilterOperator.IS_DUPLICATE)
}

private fun defaultOperatorFor(field: FilterField): FilterOperator = operatorsForField(field).first()

private fun formatBytes(bytes: Long): String {
    if (bytes <= 0L) return "0 B"
    val units = arrayOf("B", "KB", "MB", "GB", "TB")
    val digitGroups = (Math.log10(bytes.toDouble()) / Math.log10(1024.0)).toInt().coerceIn(0, units.lastIndex)
    return "${DecimalFormat("#,##0.#").format(bytes / Math.pow(1024.0, digitGroups.toDouble()))} ${units[digitGroups]}"
}

private fun formatDate(ms: Long): String =
    SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.getDefault()).format(Date(ms))
