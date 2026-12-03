package com.smartfm.app.engine

import android.content.Context
import android.net.Uri
import com.smartfm.app.model.DuplicateStrategy
import com.smartfm.app.model.FileCategory
import com.smartfm.app.model.FileEntry
import com.smartfm.app.model.FilterEvaluationResult
import com.smartfm.app.model.FilterField
import com.smartfm.app.model.FilterOperator
import com.smartfm.app.model.FilterQuery
import com.smartfm.app.model.FilterRule
import com.smartfm.app.model.LogicalCombinator
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.security.MessageDigest
import java.time.LocalDate
import java.time.ZoneId
import kotlin.math.min

/**
 * UI-independent filter engine.
 * Executes fastest metadata checks first (size, dates, extension/category, name/path),
 * then runs size-grouped hashing ONLY on surviving candidates.
 */
suspend fun evaluateFilterEngine(
    files: List<FileEntry>,
    query: FilterQuery,
    duplicateStrategy: DuplicateStrategy,
    nowMs: Long = System.currentTimeMillis(),
    hashProvider: suspend (FileEntry, DuplicateStrategy) -> String?
): FilterEvaluationResult {
    val startNs = System.nanoTime()
    val candidateFiles = files.filter { !it.isDirectory }

    if (query.rules.isEmpty()) {
        return FilterEvaluationResult(
            matchedFiles = candidateFiles,
            duplicateGroups = emptyMap(),
            metadataCandidateCount = candidateFiles.size,
            hashedFilesCount = 0,
            elapsedMs = (System.nanoTime() - startNs) / 1_000_000L
        )
    }

    val metadataRules = query.rules.filter { it.field != FilterField.DUPLICATE }
    val duplicateRules = query.rules.filter { it.field == FilterField.DUPLICATE }

    var hashedCount = 0
    val duplicateGroups = linkedMapOf<String, List<FileEntry>>()

    val matched: List<FileEntry> = when (query.combinator) {
        LogicalCombinator.AND -> {
            // Phase 1: Fastest metadata evaluation first
            val afterMetadata = if (metadataRules.isEmpty()) {
                candidateFiles
            } else {
                candidateFiles.filter { file ->
                    metadataRules.all { rule -> evaluateMetadataRule(file, rule, nowMs) }
                }
            }

            // Phase 2: Duplicate detection ONLY on remaining candidates
            if (duplicateRules.isEmpty()) {
                afterMetadata
            } else {
                val dupEval = detectDuplicates(afterMetadata, duplicateStrategy, hashProvider)
                hashedCount = dupEval.hashedCount
                duplicateGroups.putAll(dupEval.groups)

                val dupSet = dupEval.duplicateUris
                afterMetadata.filter { file ->
                    duplicateRules.all { rule ->
                        val isDup = file.uri in dupSet
                        if (rule.negate || rule.operator == FilterOperator.NOT_IN) !isDup else isDup
                    }
                }
            }
        }

        LogicalCombinator.OR -> {
            // Phase 1: Files matching any metadata rule skip hashing unless needed
            val metadataMatchedUris = hashSetOf<String>()
            if (metadataRules.isNotEmpty()) {
                for (file in candidateFiles) {
                    if (metadataRules.any { rule -> evaluateMetadataRule(file, rule, nowMs) }) {
                        metadataMatchedUris += file.uri
                    }
                }
            }

            // Phase 2: Only check duplicates if a duplicate rule exists
            val duplicateMatchedUris = hashSetOf<String>()
            if (duplicateRules.isNotEmpty()) {
                val requiresNegatedDup = duplicateRules.any { it.negate || it.operator == FilterOperator.NOT_IN }
                // If negated duplicate rule exists, evaluate over all candidates; otherwise only un-matched files still need dup check
                val pool = if (requiresNegatedDup) candidateFiles else candidateFiles
                val dupEval = detectDuplicates(pool, duplicateStrategy, hashProvider)
                hashedCount = dupEval.hashedCount
                duplicateGroups.putAll(dupEval.groups)

                for (file in pool) {
                    val isDup = file.uri in dupEval.duplicateUris
                    val matchesDupRule = duplicateRules.any { rule ->
                        if (rule.negate || rule.operator == FilterOperator.NOT_IN) !isDup else isDup
                    }
                    if (matchesDupRule) duplicateMatchedUris += file.uri
                }
            }

            candidateFiles.filter { it.uri in metadataMatchedUris || it.uri in duplicateMatchedUris }
        }
    }

    val metadataCount = if (query.combinator == LogicalCombinator.AND) {
        if (metadataRules.isEmpty()) candidateFiles.size
        else candidateFiles.count { f -> metadataRules.all { r -> evaluateMetadataRule(f, r, nowMs) } }
    } else {
        matched.size
    }

    return FilterEvaluationResult(
        matchedFiles = matched,
        duplicateGroups = duplicateGroups,
        metadataCandidateCount = metadataCount,
        hashedFilesCount = hashedCount,
        elapsedMs = (System.nanoTime() - startNs) / 1_000_000L
    )
}

private data class DuplicateEvalOutput(
    val duplicateUris: Set<String>,
    val groups: Map<String, List<FileEntry>>,
    val hashedCount: Int
)

private suspend fun detectDuplicates(
    candidates: List<FileEntry>,
    strategy: DuplicateStrategy,
    hashProvider: suspend (FileEntry, DuplicateStrategy) -> String?
): DuplicateEvalOutput {
    // Always group by exact byte size first (O(N), zero I/O)
    val sameSizeGroups = candidates
        .filter { it.sizeBytes > 0L }
        .groupBy { it.sizeBytes }
        .filterValues { it.size > 1 }

    if (sameSizeGroups.isEmpty()) {
        return DuplicateEvalOutput(emptySet(), emptyMap(), 0)
    }

    val resultGroups = linkedMapOf<String, List<FileEntry>>()
    val duplicateUris = hashSetOf<String>()
    var hashedCount = 0

    if (strategy == DuplicateStrategy.SIZE_ONLY) {
        sameSizeGroups.forEach { (size, group) ->
            val key = "size:$size"
            resultGroups[key] = group
            group.forEach { duplicateUris += it.uri }
        }
        return DuplicateEvalOutput(duplicateUris, resultGroups, 0)
    }

    for ((size, sizeGroup) in sameSizeGroups) {
        if (strategy == DuplicateStrategy.PARTIAL_THEN_FULL_SHA256) {
            // Stage A: Fast partial fingerprint (header + footer)
            val partialBuckets = linkedMapOf<String, MutableList<FileEntry>>()
            for (file in sizeGroup) {
                val partial = hashProvider(file, DuplicateStrategy.PARTIAL_THEN_FULL_SHA256)
                hashedCount++
                if (partial != null) {
                    partialBuckets.getOrPut(partial) { mutableListOf() }.add(file)
                }
            }
            // Stage B: Full SHA-256 only on partial collisions
            for ((_, partialGroup) in partialBuckets) {
                if (partialGroup.size < 2) continue
                val fullBuckets = linkedMapOf<String, MutableList<FileEntry>>()
                for (file in partialGroup) {
                    val full = hashProvider(file, DuplicateStrategy.FULL_SHA256)
                    hashedCount++
                    if (full != null) {
                        fullBuckets.getOrPut(full) { mutableListOf() }.add(file)
                    }
                }
                fullBuckets.filterValues { it.size > 1 }.forEach { (hash, group) ->
                    resultGroups["sha256:$hash ($size B)"] = group
                    group.forEach { duplicateUris += it.uri }
                }
            }
        } else {
            val hashBuckets = linkedMapOf<String, MutableList<FileEntry>>()
            for (file in sizeGroup) {
                val digest = hashProvider(file, strategy)
                hashedCount++
                if (digest != null) {
                    hashBuckets.getOrPut(digest) { mutableListOf() }.add(file)
                }
            }
            val prefix = if (strategy == DuplicateStrategy.FAST_MD5) "md5" else "sha256"
            hashBuckets.filterValues { it.size > 1 }.forEach { (hash, group) ->
                resultGroups["$prefix:$hash ($size B)"] = group
                group.forEach { duplicateUris += it.uri }
            }
        }
    }

    return DuplicateEvalOutput(duplicateUris, resultGroups, hashedCount)
}

internal fun evaluateMetadataRule(file: FileEntry, rule: FilterRule, nowMs: Long): Boolean {
    val rawMatch = when (rule.field) {
        FilterField.SIZE -> {
            val thresholdBytes = parseSizeBytes(rule.value) ?: return true
            when (rule.operator) {
                FilterOperator.GREATER_THAN -> file.sizeBytes > thresholdBytes
                FilterOperator.LESS_THAN -> file.sizeBytes < thresholdBytes
                else -> file.sizeBytes == thresholdBytes
            }
        }

        FilterField.MODIFIED_DATE,
        FilterField.CREATED_DATE,
        FilterField.ACCESSED_DATE -> {
            val targetMs = when (rule.field) {
                FilterField.MODIFIED_DATE -> file.modifiedAtMs
                FilterField.CREATED_DATE -> file.createdAtMs
                else -> file.accessedAtMs
            }
            evaluateDateOperator(targetMs, rule, nowMs)
        }

        FilterField.EXTENSION -> {
            val tokens = splitTokens(rule.value).map { it.trimStart('.').lowercase() }.toSet()
            val fileExt = file.extension.trimStart('.').lowercase()
            when (rule.operator) {
                FilterOperator.NOT_IN -> fileExt !in tokens
                else -> fileExt in tokens
            }
        }

        FilterField.CATEGORY -> {
            val tokens = splitTokens(rule.value).map { it.uppercase() }.toSet()
            val catName = file.category.name
            val catLabel = file.category.labelAr
            val matches = catName in tokens || rule.value.contains(catLabel, ignoreCase = true)
            when (rule.operator) {
                FilterOperator.NOT_IN -> !matches
                else -> matches
            }
        }

        FilterField.NAME -> evaluateTextRule(file.name, rule)
        FilterField.PATH -> evaluateTextRule(file.relativePath, rule)
        FilterField.DUPLICATE -> true
    }

    return if (rule.negate) !rawMatch else rawMatch
}

private fun evaluateDateOperator(timestampMs: Long, rule: FilterRule, nowMs: Long): Boolean {
    return when (rule.operator) {
        FilterOperator.OLDER_THAN_DAYS -> {
            val days = rule.value.trim().toLongOrNull() ?: return true
            val cutoffMs = nowMs - days * 86_400_000L
            timestampMs < cutoffMs
        }
        FilterOperator.BEFORE -> {
            val endMs = parseDateEndMs(rule.value) ?: return true
            timestampMs <= endMs
        }
        FilterOperator.AFTER -> {
            val startMs = parseDateStartMs(rule.value) ?: return true
            timestampMs >= startMs
        }
        FilterOperator.BETWEEN -> {
            val startMs = parseDateStartMs(rule.value) ?: return true
            val endMs = parseDateEndMs(rule.secondaryValue) ?: return true
            timestampMs in startMs..endMs
        }
        else -> true
    }
}

private fun evaluateTextRule(text: String, rule: FilterRule): Boolean {
    return when (rule.operator) {
        FilterOperator.CONTAINS -> {
            // Supports comma/pipe separated OR terms for convenience (e.g. "(1), copy")
            val terms = splitTokens(rule.value)
            terms.any { term -> text.contains(term, ignoreCase = true) }
        }
        FilterOperator.STARTS_WITH -> text.startsWith(rule.value.trim(), ignoreCase = true)
        FilterOperator.REGEX -> runCatching {
            Regex(rule.value, RegexOption.IGNORE_CASE).containsMatchIn(text)
        }.getOrDefault(false)
        FilterOperator.NOT_IN -> {
            val terms = splitTokens(rule.value)
            terms.none { term -> text.contains(term, ignoreCase = true) }
        }
        else -> text.contains(rule.value, ignoreCase = true)
    }
}

private fun splitTokens(raw: String): List<String> =
    raw.split(',', '|').map { it.trim() }.filter { it.isNotEmpty() }

fun parseSizeBytes(raw: String): Long? {
    val clean = raw.trim().uppercase()
    val regex = Regex("""^(\d+(?:\.\d+)?)\s*(B|KB|MB|GB)?$""")
    val match = regex.matchEntire(clean) ?: return clean.toLongOrNull()
    val number = match.groupValues[1].toDoubleOrNull() ?: return null
    val multiplier = when (match.groupValues[2]) {
        "KB" -> 1024.0
        "MB" -> 1024.0 * 1024.0
        "GB" -> 1024.0 * 1024.0 * 1024.0
        else -> 1.0
    }
    return (number * multiplier).toLong()
}

private fun parseDateStartMs(raw: String): Long? = runCatching {
    LocalDate.parse(raw.trim()).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli()
}.getOrNull()

private fun parseDateEndMs(raw: String): Long? = runCatching {
    LocalDate.parse(raw.trim()).plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli() - 1
}.getOrNull()

class SafHashProvider(private val context: Context) {
    private val cache = mutableMapOf<String, String>()

    suspend fun computeHash(entry: FileEntry, strategy: DuplicateStrategy): String? = withContext(Dispatchers.IO) {
        if (strategy == DuplicateStrategy.SIZE_ONLY) return@withContext null
        val cacheKey = "${entry.uri}:${entry.modifiedAtMs}:${strategy.name}"
        cache[cacheKey]?.let { return@withContext it }

        val uri = Uri.parse(entry.uri)
        val digest = when (strategy) {
            DuplicateStrategy.FAST_MD5 -> hashFullStream(uri, "MD5")
            DuplicateStrategy.FULL_SHA256 -> hashFullStream(uri, "SHA-256")
            DuplicateStrategy.PARTIAL_THEN_FULL_SHA256 -> hashPartialHeaderFooter(uri, entry.sizeBytes)
            DuplicateStrategy.SIZE_ONLY -> null
        }

        if (digest != null) {
            cache[cacheKey] = digest
        }
        digest
    }

    private fun hashFullStream(uri: Uri, algorithm: String): String? = runCatching {
        val md = MessageDigest.getInstance(algorithm)
        val buffer = ByteArray(DEFAULT_BUFFER_SIZE * 4)
        context.contentResolver.openInputStream(uri)?.use { stream ->
            var read = stream.read(buffer)
            while (read > 0) {
                md.update(buffer, 0, read)
                read = stream.read(buffer)
            }
        } ?: return null
        md.digest().joinToString("") { "%02x".format(it) }
    }.getOrNull()

    private fun hashPartialHeaderFooter(uri: Uri, sizeBytes: Long): String? = runCatching {
        val chunkSize = 64 * 1024 // 64 KB head + 64 KB tail
        val md = MessageDigest.getInstance("SHA-256")
        md.update(sizeBytes.toString().toByteArray())

        context.contentResolver.openFileDescriptor(uri, "r")?.use { pfd ->
            java.io.FileInputStream(pfd.fileDescriptor).use { fis ->
                val headLen = min(chunkSize.toLong(), sizeBytes).toInt()
                val headBuf = ByteArray(headLen)
                val headRead = fis.read(headBuf)
                if (headRead > 0) md.update(headBuf, 0, headRead)

                if (sizeBytes > chunkSize * 2L) {
                    fis.channel.position(sizeBytes - chunkSize)
                    val tailBuf = ByteArray(chunkSize)
                    val tailRead = fis.read(tailBuf)
                    if (tailRead > 0) md.update(tailBuf, 0, tailRead)
                }
            }
        } ?: return hashFullStream(uri, "SHA-256")

        md.digest().joinToString("") { "%02x".format(it) }
    }.getOrNull()
}
