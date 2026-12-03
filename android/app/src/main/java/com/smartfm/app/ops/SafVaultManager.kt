package com.smartfm.app.ops

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import androidx.documentfile.provider.DocumentFile
import com.smartfm.app.model.DryRunPreviewItem
import com.smartfm.app.model.DryRunReport
import com.smartfm.app.model.FileActionType
import com.smartfm.app.model.FileCategory
import com.smartfm.app.model.FileEntry
import com.smartfm.app.model.FilterField
import com.smartfm.app.model.FilterOperator
import com.smartfm.app.model.FilterPreset
import com.smartfm.app.model.FilterQuery
import com.smartfm.app.model.FilterRule
import com.smartfm.app.model.LogicalCombinator
import com.smartfm.app.model.UndoBatch
import com.smartfm.app.model.UndoItem
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.util.UUID

class SafVaultManager(private val context: Context) {

    companion object {
        const val VAULT_DIR_NAME = ".smartfm_vault"
        const val TRASH_DIR_NAME = ".trash"
        const val QUARANTINE_DIR_NAME = ".quarantine"
        const val UNDO_LOG_FILE = "undo_log.json"
        const val PRESETS_FILE = "presets.json"
    }

    suspend fun scanSafTree(rootUri: Uri): List<FileEntry> = withContext(Dispatchers.IO) {
        val rootDoc = DocumentFile.fromTreeUri(context, rootUri) ?: return@withContext emptyList()
        val collected = mutableListOf<FileEntry>()
        traverseDirectory(rootDoc, "", collected)
        collected
    }

    private fun traverseDirectory(
        dir: DocumentFile,
        prefix: String,
        out: MutableList<FileEntry>
    ) {
        val dirUri = dir.uri.toString()
        for (child in dir.listFiles()) {
            val name = child.name ?: continue
            if (name == VAULT_DIR_NAME) continue // Keep internal vault hidden from normal scans

            val relPath = if (prefix.isEmpty()) name else "$prefix/$name"
            if (child.isDirectory) {
                traverseDirectory(child, relPath, out)
            } else {
                val ext = name.substringAfterLast('.', "").lowercase()
                val modified = child.lastModified().takeIf { it > 0L } ?: System.currentTimeMillis()
                out += FileEntry(
                    uri = child.uri.toString(),
                    parentUri = dirUri,
                    name = name,
                    relativePath = relPath,
                    sizeBytes = child.length().coerceAtLeast(0L),
                    modifiedAtMs = modified,
                    createdAtMs = modified,
                    accessedAtMs = modified,
                    extension = ext,
                    mimeType = child.type ?: "application/octet-stream",
                    category = FileCategory.fromExtension(ext),
                    isDirectory = false
                )
            }
        }
    }

    suspend fun buildDryRunReport(
        rootUri: Uri,
        files: List<FileEntry>,
        action: FileActionType,
        customTargetDirUri: Uri? = null
    ): DryRunReport = withContext(Dispatchers.IO) {
        val targetDir = resolveTargetDirectory(rootUri, action, customTargetDirUri, createIfMissing = false)
        val existingNames = targetDir?.listFiles()?.mapNotNull { it.name }?.toMutableSet() ?: mutableSetOf()
        val destLabel = when (action) {
            FileActionType.TRASH -> "$VAULT_DIR_NAME/$TRASH_DIR_NAME"
            FileActionType.QUARANTINE -> "$VAULT_DIR_NAME/$QUARANTINE_DIR_NAME"
            FileActionType.MOVE -> targetDir?.name ?: "المجلد المحدد"
            FileActionType.VIEW -> "معاينة"
        }

        val items = files.map { file ->
            val uniqueName = resolveUniqueName(file.name, existingNames)
            existingNames += uniqueName
            DryRunPreviewItem(
                file = file,
                resolvedTargetName = uniqueName,
                destinationLabel = destLabel
            )
        }

        DryRunReport(
            action = action,
            items = items,
            totalCount = items.size,
            totalBytes = items.sumOf { it.file.sizeBytes }
        )
    }

    suspend fun executeAction(
        rootUri: Uri,
        files: List<FileEntry>,
        action: FileActionType,
        customTargetDirUri: Uri? = null
    ): UndoBatch? = withContext(Dispatchers.IO) {
        if (action == FileActionType.VIEW || files.isEmpty()) return@withContext null

        val targetDir = resolveTargetDirectory(rootUri, action, customTargetDirUri, createIfMissing = true)
            ?: return@withContext null
        val existingNames = targetDir.listFiles().mapNotNull { it.name }.toMutableSet()
        val undoItems = mutableListOf<UndoItem>()

        for (file in files) {
            val sourceUri = Uri.parse(file.uri)
            val sourceParentUri = Uri.parse(file.parentUri)
            val uniqueName = resolveUniqueName(file.name, existingNames)
            existingNames += uniqueName

            val movedUri = moveSafDocument(
                sourceUri = sourceUri,
                sourceParentUri = sourceParentUri,
                targetDir = targetDir,
                desiredName = uniqueName,
                mimeType = file.mimeType
            )

            if (movedUri != null) {
                undoItems += UndoItem(
                    originalUri = file.uri,
                    originalParentUri = file.parentUri,
                    originalName = file.name,
                    targetUri = movedUri.toString(),
                    targetName = uniqueName,
                    sizeBytes = file.sizeBytes
                )
            }
        }

        if (undoItems.isEmpty()) return@withContext null

        val batch = UndoBatch(
            batchId = UUID.randomUUID().toString(),
            timestampMs = System.currentTimeMillis(),
            action = action,
            items = undoItems
        )
        appendUndoBatch(rootUri, batch)
        batch
    }

    suspend fun undoLastBatch(rootUri: Uri): UndoBatch? = withContext(Dispatchers.IO) {
        val batches = readUndoLog(rootUri).toMutableList()
        val lastBatch = batches.removeLastOrNull() ?: return@withContext null

        for (item in lastBatch.items) {
            val currentDoc = DocumentFile.fromSingleUri(context, Uri.parse(item.targetUri)) ?: continue
            val currentParent = currentDoc.parentFile ?: resolveTargetDirectory(rootUri, lastBatch.action, null, createIfMissing = false)
            val restoreParent = DocumentFile.fromTreeUri(context, Uri.parse(item.originalParentUri))
                ?: DocumentFile.fromTreeUri(context, rootUri)
                ?: continue

            val existing = restoreParent.listFiles().mapNotNull { it.name }.toMutableSet()
            val safeRestoreName = resolveUniqueName(item.originalName, existing)
            val currentParentUri = currentParent?.uri ?: Uri.parse(item.targetUri)

            moveSafDocument(
                sourceUri = Uri.parse(item.targetUri),
                sourceParentUri = currentParentUri,
                targetDir = restoreParent,
                desiredName = safeRestoreName,
                mimeType = currentDoc.type ?: "application/octet-stream"
            )
        }

        writeUndoLog(rootUri, batches)
        lastBatch
    }

    suspend fun readUndoLog(rootUri: Uri): List<UndoBatch> = withContext(Dispatchers.IO) {
        val vault = ensureVaultDir(rootUri, create = false) ?: return@withContext emptyList()
        val logFile = vault.findFile(UNDO_LOG_FILE) ?: return@withContext emptyList()
        val text = readText(logFile.uri) ?: return@withContext emptyList()
        parseUndoLogJson(text)
    }

    suspend fun readPresets(rootUri: Uri?): List<FilterPreset> = withContext(Dispatchers.IO) {
        if (rootUri == null) return@withContext defaultPresets()
        val vault = ensureVaultDir(rootUri, create = true) ?: return@withContext defaultPresets()
        val file = vault.findFile(PRESETS_FILE)
        if (file == null) {
            val defaults = defaultPresets()
            writePresets(rootUri, defaults)
            return@withContext defaults
        }
        val text = readText(file.uri) ?: return@withContext defaultPresets()
        val parsed = parsePresetsJson(text)
        parsed.ifEmpty { defaultPresets() }
    }

    suspend fun writePresets(rootUri: Uri, presets: List<FilterPreset>) = withContext(Dispatchers.IO) {
        val vault = ensureVaultDir(rootUri, create = true) ?: return@withContext
        val file = vault.findFile(PRESETS_FILE)
            ?: vault.createFile("application/json", PRESETS_FILE)
            ?: return@withContext
        writeText(file.uri, serializePresetsJson(presets))
    }

    fun openFileExternally(file: FileEntry) {
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(Uri.parse(file.uri), file.mimeType.ifBlank { "*/*" })
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(Intent.createChooser(intent, "فتح الملف"))
    }

    private fun resolveTargetDirectory(
        rootUri: Uri,
        action: FileActionType,
        customTargetDirUri: Uri?,
        createIfMissing: Boolean
    ): DocumentFile? {
        return when (action) {
            FileActionType.MOVE -> customTargetDirUri?.let { DocumentFile.fromTreeUri(context, it) }
                ?: DocumentFile.fromTreeUri(context, rootUri)
            FileActionType.QUARANTINE -> {
                val vault = ensureVaultDir(rootUri, createIfMissing) ?: return null
                vault.findFile(QUARANTINE_DIR_NAME)
                    ?: if (createIfMissing) vault.createDirectory(QUARANTINE_DIR_NAME) else null
            }
            FileActionType.TRASH -> {
                val vault = ensureVaultDir(rootUri, createIfMissing) ?: return null
                vault.findFile(TRASH_DIR_NAME)
                    ?: if (createIfMissing) vault.createDirectory(TRASH_DIR_NAME) else null
            }
            FileActionType.VIEW -> null
        }
    }

    private fun ensureVaultDir(rootUri: Uri, create: Boolean): DocumentFile? {
        val root = DocumentFile.fromTreeUri(context, rootUri) ?: return null
        return root.findFile(VAULT_DIR_NAME)
            ?: if (create) root.createDirectory(VAULT_DIR_NAME) else null
    }

    private fun moveSafDocument(
        sourceUri: Uri,
        sourceParentUri: Uri,
        targetDir: DocumentFile,
        desiredName: String,
        mimeType: String
    ): Uri? {
        // Rename first if needed to prevent overwriting any existing target file
        val sourceDoc = DocumentFile.fromSingleUri(context, sourceUri) ?: return null
        val effectiveSourceUri = if (sourceDoc.name != desiredName) {
            runCatching {
                DocumentsContract.renameDocument(context.contentResolver, sourceUri, desiredName)
            }.getOrNull() ?: sourceUri
        } else {
            sourceUri
        }

        // Fast zero-copy move within the same SAF storage provider
        val movedDirect = runCatching {
            DocumentsContract.moveDocument(
                context.contentResolver,
                effectiveSourceUri,
                sourceParentUri,
                targetDir.uri
            )
        }.getOrNull()

        if (movedDirect != null) return movedDirect

        // Fallback for providers that don't implement moveDocument: stream copy + delete
        val created = targetDir.createFile(mimeType, desiredName) ?: return null
        val copied = runCatching {
            context.contentResolver.openInputStream(effectiveSourceUri)?.use { input ->
                context.contentResolver.openOutputStream(created.uri)?.use { output ->
                    input.copyTo(output)
                }
            }
            true
        }.getOrDefault(false)

        return if (copied) {
            DocumentsContract.deleteDocument(context.contentResolver, effectiveSourceUri)
            created.uri
        } else {
            created.delete()
            null
        }
    }

    private fun resolveUniqueName(originalName: String, existingNames: Set<String>): String {
        if (originalName !in existingNames) return originalName
        val dotIdx = originalName.lastIndexOf('.')
        val base = if (dotIdx > 0) originalName.substring(0, dotIdx) else originalName
        val ext = if (dotIdx > 0) originalName.substring(dotIdx) else ""
        var counter = 1
        while (true) {
            val candidate = "$base ($counter)$ext"
            if (candidate !in existingNames) return candidate
            counter++
        }
    }

    private suspend fun appendUndoBatch(rootUri: Uri, batch: UndoBatch) {
        val current = readUndoLog(rootUri).toMutableList()
        current += batch
        writeUndoLog(rootUri, current)
    }

    private fun writeUndoLog(rootUri: Uri, batches: List<UndoBatch>) {
        val vault = ensureVaultDir(rootUri, create = true) ?: return
        val file = vault.findFile(UNDO_LOG_FILE)
            ?: vault.createFile("application/json", UNDO_LOG_FILE)
            ?: return
        writeText(file.uri, serializeUndoLogJson(batches))
    }

    private fun readText(uri: Uri): String? = runCatching {
        context.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() }
    }.getOrNull()

    private fun writeText(uri: Uri, content: String) {
        runCatching {
            context.contentResolver.openOutputStream(uri, "wt")?.bufferedWriter()?.use {
                it.write(content)
            }
        }
    }

    fun defaultPresets(): List<FilterPreset> {
        val today = LocalDate.now()
        val monthStart = today.minusDays(30).toString()
        val todayStr = today.toString()

        return listOf(
            FilterPreset(
                id = "heavy_old_non_docs",
                name = "صائد الملفات الثقيلة القديمة",
                description = "حجم أكبر من 200MB + أقدم من 60 يوماً + ليست مستندات",
                query = FilterQuery(
                    combinator = LogicalCombinator.AND,
                    rules = listOf(
                        FilterRule("r1", FilterField.SIZE, FilterOperator.GREATER_THAN, "200MB"),
                        FilterRule("r2", FilterField.MODIFIED_DATE, FilterOperator.OLDER_THAN_DAYS, "60"),
                        FilterRule("r3", FilterField.CATEGORY, FilterOperator.NOT_IN, "DOCUMENTS")
                    )
                )
            ),
            FilterPreset(
                id = "duplicate_downloads",
                name = "تنظيف التنزيلات المتكررة",
                description = "داخل Downloads + الاسم يحتوي (1) أو copy",
                query = FilterQuery(
                    combinator = LogicalCombinator.AND,
                    rules = listOf(
                        FilterRule("r4", FilterField.PATH, FilterOperator.CONTAINS, "Downloads"),
                        FilterRule("r5", FilterField.NAME, FilterOperator.CONTAINS, "(1), copy")
                    )
                )
            ),
            FilterPreset(
                id = "period_collector",
                name = "تجميع فترة محددة",
                description = "ملفات بين تاريخين + امتدادات أو كلمات مطابقة",
                query = FilterQuery(
                    combinator = LogicalCombinator.AND,
                    rules = listOf(
                        FilterRule("r6", FilterField.MODIFIED_DATE, FilterOperator.BETWEEN, monthStart, todayStr),
                        FilterRule("r7", FilterField.EXTENSION, FilterOperator.IN, "pdf, docx, jpg, zip")
                    )
                )
            )
        )
    }

    private fun serializeUndoLogJson(batches: List<UndoBatch>): String {
        val arr = JSONArray()
        batches.forEach { batch ->
            val obj = JSONObject()
            obj.put("batchId", batch.batchId)
            obj.put("timestampMs", batch.timestampMs)
            obj.put("action", batch.action.name)
            val itemsArr = JSONArray()
            batch.items.forEach { item ->
                itemsArr.put(JSONObject().apply {
                    put("originalUri", item.originalUri)
                    put("originalParentUri", item.originalParentUri)
                    put("originalName", item.originalName)
                    put("targetUri", item.targetUri)
                    put("targetName", item.targetName)
                    put("sizeBytes", item.sizeBytes)
                })
            }
            obj.put("items", itemsArr)
            arr.put(obj)
        }
        return arr.toString(2)
    }

    private fun parseUndoLogJson(raw: String): List<UndoBatch> = runCatching {
        val arr = JSONArray(raw)
        List(arr.length()) { i ->
            val obj = arr.getJSONObject(i)
            val itemsArr = obj.getJSONArray("items")
            val items = List(itemsArr.length()) { j ->
                val itObj = itemsArr.getJSONObject(j)
                UndoItem(
                    originalUri = itObj.getString("originalUri"),
                    originalParentUri = itObj.getString("originalParentUri"),
                    originalName = itObj.getString("originalName"),
                    targetUri = itObj.getString("targetUri"),
                    targetName = itObj.getString("targetName"),
                    sizeBytes = itObj.optLong("sizeBytes", 0L)
                )
            }
            UndoBatch(
                batchId = obj.getString("batchId"),
                timestampMs = obj.getLong("timestampMs"),
                action = FileActionType.valueOf(obj.getString("action")),
                items = items
            )
        }
    }.getOrDefault(emptyList())

    private fun serializePresetsJson(presets: List<FilterPreset>): String {
        val arr = JSONArray()
        presets.forEach { preset ->
            val rulesArr = JSONArray()
            preset.query.rules.forEach { r ->
                rulesArr.put(JSONObject().apply {
                    put("id", r.id)
                    put("field", r.field.name)
                    put("operator", r.operator.name)
                    put("value", r.value)
                    put("secondaryValue", r.secondaryValue)
                    put("negate", r.negate)
                })
            }
            arr.put(JSONObject().apply {
                put("id", preset.id)
                put("name", preset.name)
                put("description", preset.description)
                put("combinator", preset.query.combinator.name)
                put("rules", rulesArr)
            })
        }
        return arr.toString(2)
    }

    private fun parsePresetsJson(raw: String): List<FilterPreset> = runCatching {
        val arr = JSONArray(raw)
        List(arr.length()) { i ->
            val obj = arr.getJSONObject(i)
            val rulesArr = obj.getJSONArray("rules")
            val rules = List(rulesArr.length()) { j ->
                val rObj = rulesArr.getJSONObject(j)
                FilterRule(
                    id = rObj.getString("id"),
                    field = FilterField.valueOf(rObj.getString("field")),
                    operator = FilterOperator.valueOf(rObj.getString("operator")),
                    value = rObj.optString("value", ""),
                    secondaryValue = rObj.optString("secondaryValue", ""),
                    negate = rObj.optBoolean("negate", false)
                )
            }
            FilterPreset(
                id = obj.getString("id"),
                name = obj.getString("name"),
                description = obj.optString("description", ""),
                query = FilterQuery(
                    combinator = LogicalCombinator.valueOf(obj.getString("combinator")),
                    rules = rules
                )
            )
        }
    }.getOrDefault(emptyList())
}
