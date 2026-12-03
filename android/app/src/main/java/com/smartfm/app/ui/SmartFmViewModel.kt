package com.smartfm.app.ui

import android.app.Application
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.smartfm.app.data.SettingsRepository
import com.smartfm.app.engine.SafHashProvider
import com.smartfm.app.engine.evaluateFilterEngine
import com.smartfm.app.model.DryRunReport
import com.smartfm.app.model.DuplicateStrategy
import com.smartfm.app.model.FileActionType
import com.smartfm.app.model.FileEntry
import com.smartfm.app.model.FilterEvaluationResult
import com.smartfm.app.model.FilterPreset
import com.smartfm.app.model.FilterQuery
import com.smartfm.app.model.FilterRule
import com.smartfm.app.model.LogicalCombinator
import com.smartfm.app.model.UndoBatch
import com.smartfm.app.ops.SafVaultManager
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class SmartFmUiState(
    val rootUri: String? = null,
    val allFiles: List<FileEntry> = emptyList(),
    val query: FilterQuery = FilterQuery(),
    val evaluation: FilterEvaluationResult = FilterEvaluationResult(emptyList(), emptyMap(), 0, 0, 0L),
    val selectedUris: Set<String> = emptySet(),
    val presets: List<FilterPreset> = emptyList(),
    val undoBatches: List<UndoBatch> = emptyList(),
    val pendingDryRun: DryRunReport? = null,
    val isScanning: Boolean = false,
    val statusMessage: String? = null
)

class SmartFmViewModel(application: Application) : AndroidViewModel(application) {
    private val settingsRepo = SettingsRepository(application)
    private val vaultManager = SafVaultManager(application)
    private val hashProvider = SafHashProvider(application)

    val duplicateStrategy: StateFlow<DuplicateStrategy> = settingsRepo.duplicateStrategyFlow
        .stateIn(viewModelScope, SharingStarted.Eagerly, DuplicateStrategy.PARTIAL_THEN_FULL_SHA256)

    private val _uiState = MutableStateFlow(
        SmartFmUiState(presets = vaultManager.defaultPresets())
    )
    val uiState: StateFlow<SmartFmUiState> = _uiState.asStateFlow()

    init {
        viewModelScope.launch {
            val savedRoot = settingsRepo.safRootUriFlow.first()
            if (savedRoot != null) {
                loadSafRoot(Uri.parse(savedRoot))
            }
        }

        // Immediately re-evaluate active filters whenever DuplicateStrategy changes in DataStore
        viewModelScope.launch {
            duplicateStrategy.collect {
                runFilterEvaluation()
            }
        }
    }

    fun onSafTreeSelected(uri: Uri) {
        viewModelScope.launch {
            settingsRepo.setSafRootUri(uri.toString())
            loadSafRoot(uri)
        }
    }

    fun loadSafRoot(uri: Uri) {
        viewModelScope.launch {
            _uiState.update { it.copy(isScanning = true, rootUri = uri.toString()) }
            val files = vaultManager.scanSafTree(uri)
            val presets = vaultManager.readPresets(uri)
            val undo = vaultManager.readUndoLog(uri)
            _uiState.update {
                it.copy(
                    allFiles = files,
                    presets = presets,
                    undoBatches = undo,
                    isScanning = false,
                    selectedUris = emptySet()
                )
            }
            runFilterEvaluation()
        }
    }

    fun setDuplicateStrategy(strategy: DuplicateStrategy) {
        viewModelScope.launch {
            settingsRepo.setDuplicateStrategy(strategy)
            _uiState.update { it.copy(statusMessage = "تم تحديث استراتيجية التكرار: ${strategy.labelAr}") }
        }
    }

    fun setCombinator(combinator: LogicalCombinator) {
        _uiState.update { it.copy(query = it.query.copy(combinator = combinator)) }
        runFilterEvaluation()
    }

    fun addOrUpdateRule(rule: FilterRule) {
        _uiState.update { state ->
            val updated = state.query.rules.toMutableList()
            val idx = updated.indexOfFirst { it.id == rule.id }
            if (idx >= 0) updated[idx] = rule else updated += rule
            state.copy(query = state.query.copy(rules = updated))
        }
        runFilterEvaluation()
    }

    fun removeRule(ruleId: String) {
        _uiState.update { state ->
            state.copy(query = state.query.copy(rules = state.query.rules.filterNot { it.id == ruleId }))
        }
        runFilterEvaluation()
    }

    fun clearRules() {
        _uiState.update { it.copy(query = FilterQuery()) }
        runFilterEvaluation()
    }

    fun applyPreset(preset: FilterPreset) {
        _uiState.update { it.copy(query = preset.query, statusMessage = "تم تطبيق القالب: ${preset.name}") }
        runFilterEvaluation()
    }

    fun savePreset(preset: FilterPreset) {
        viewModelScope.launch {
            val updated = _uiState.value.presets.toMutableList()
            val idx = updated.indexOfFirst { it.id == preset.id }
            if (idx >= 0) updated[idx] = preset else updated += preset
            _uiState.update { it.copy(presets = updated, statusMessage = "تم حفظ القالب بصيغة JSON") }
            _uiState.value.rootUri?.let { vaultManager.writePresets(Uri.parse(it), updated) }
        }
    }

    fun toggleSelection(uri: String) {
        _uiState.update { state ->
            val next = state.selectedUris.toMutableSet()
            if (!next.add(uri)) next.remove(uri)
            state.copy(selectedUris = next)
        }
    }

    fun selectAllMatched() {
        _uiState.update { state ->
            state.copy(selectedUris = state.evaluation.matchedFiles.map { it.uri }.toSet())
        }
    }

    fun clearSelection() {
        _uiState.update { it.copy(selectedUris = emptySet()) }
    }

    fun openFile(file: FileEntry) {
        vaultManager.openFileExternally(file)
    }

    // Mandatory Dry Run gate before any Move / Quarantine / Trash action
    fun requestDryRun(action: FileActionType, customTargetUri: Uri? = null) {
        val root = _uiState.value.rootUri ?: return
        val targets = targetFilesForAction()
        if (targets.isEmpty()) return

        viewModelScope.launch {
            val report = vaultManager.buildDryRunReport(
                rootUri = Uri.parse(root),
                files = targets,
                action = action,
                customTargetDirUri = customTargetUri
            )
            _uiState.update { it.copy(pendingDryRun = report) }
        }
    }

    fun dismissDryRun() {
        _uiState.update { it.copy(pendingDryRun = null) }
    }

    fun confirmDryRunExecution(customTargetUri: Uri? = null) {
        val report = _uiState.value.pendingDryRun ?: return
        val root = _uiState.value.rootUri ?: return
        viewModelScope.launch {
            val batch = vaultManager.executeAction(
                rootUri = Uri.parse(root),
                files = report.items.map { it.file },
                action = report.action,
                customTargetDirUri = customTargetUri
            )
            _uiState.update {
                it.copy(
                    pendingDryRun = null,
                    statusMessage = if (batch != null) "تم تنفيذ ${report.action.labelAr} على ${batch.items.size} ملف" else "تعذر تنفيذ العملية"
                )
            }
            loadSafRoot(Uri.parse(root))
        }
    }

    fun undoLastBatch() {
        val root = _uiState.value.rootUri ?: return
        viewModelScope.launch {
            val undone = vaultManager.undoLastBatch(Uri.parse(root))
            _uiState.update {
                it.copy(
                    statusMessage = if (undone != null) "تم التراجع واستعادة ${undone.items.size} ملف" else "لا توجد عمليات للتراجع"
                )
            }
            loadSafRoot(Uri.parse(root))
        }
    }

    private fun targetFilesForAction(): List<FileEntry> {
        val state = _uiState.value
        val matched = state.evaluation.matchedFiles
        return if (state.selectedUris.isEmpty()) matched
        else matched.filter { it.uri in state.selectedUris }
    }

    private fun runFilterEvaluation() {
        val snapshot = _uiState.value
        val strategy = duplicateStrategy.value
        viewModelScope.launch {
            val result = evaluateFilterEngine(
                files = snapshot.allFiles,
                query = snapshot.query,
                duplicateStrategy = strategy,
                hashProvider = hashProvider::computeHash
            )
            _uiState.update { it.copy(evaluation = result) }
        }
    }
}
