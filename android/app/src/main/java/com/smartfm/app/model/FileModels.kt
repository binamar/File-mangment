package com.smartfm.app.model

enum class FileCategory(val labelAr: String, val extensions: Set<String>) {
    DOCUMENTS("مستندات", setOf("pdf", "doc", "docx", "txt", "rtf", "xls", "xlsx", "ppt", "pptx", "csv", "md", "odt")),
    IMAGES("صور", setOf("jpg", "jpeg", "png", "webp", "gif", "bmp", "heic", "svg")),
    VIDEO("فيديو", setOf("mp4", "mkv", "mov", "avi", "webm", "3gp", "flv")),
    ARCHIVE("أرشيف", setOf("zip", "rar", "7z", "tar", "gz", "bz2", "apk")),
    AUDIO("صوتيات", setOf("mp3", "wav", "ogg", "m4a", "flac", "aac")),
    OTHER("أخرى", emptySet());

    companion object {
        fun fromExtension(ext: String): FileCategory {
            val clean = ext.lowercase().trimStart('.')
            return entries.firstOrNull { clean in it.extensions } ?: OTHER
        }
    }
}

data class FileEntry(
    val uri: String,
    val parentUri: String,
    val name: String,
    val relativePath: String,
    val sizeBytes: Long,
    val modifiedAtMs: Long,
    val createdAtMs: Long,
    val accessedAtMs: Long,
    val extension: String,
    val mimeType: String,
    val category: FileCategory = FileCategory.fromExtension(extension),
    val isDirectory: Boolean = false
)

enum class FilterField(val labelAr: String) {
    SIZE("الحجم"),
    MODIFIED_DATE("تاريخ التعديل"),
    CREATED_DATE("تاريخ الإنشاء"),
    ACCESSED_DATE("تاريخ الوصول"),
    EXTENSION("الامتداد"),
    CATEGORY("الفئة"),
    NAME("الاسم"),
    PATH("المسار"),
    DUPLICATE("التكرار")
}

enum class FilterOperator(val labelAr: String) {
    GREATER_THAN("أكبر من"),
    LESS_THAN("أصغر من"),
    BEFORE("قبل تاريخ"),
    AFTER("بعد تاريخ"),
    BETWEEN("بين تاريخين"),
    OLDER_THAN_DAYS("أقدم من (يوم)"),
    IN("يطابق / ضمن"),
    NOT_IN("يستبعد"),
    CONTAINS("يحتوي"),
    STARTS_WITH("يبدأ بـ"),
    REGEX("تعبير نمطي Regex"),
    IS_DUPLICATE("ملف مكرر")
}

enum class LogicalCombinator(val labelAr: String) {
    AND("و (AND — جميع الشروط)"),
    OR("أو (OR — أي شرط)")
}

enum class DuplicateStrategy(val labelAr: String, val descriptionAr: String) {
    PARTIAL_THEN_FULL_SHA256(
        "فحص جزئي ثم SHA-256 كامل",
        "يقارن الحجم ثم أول وآخر 64KB وأخيراً SHA-256 الكامل للمرشحين فقط."
    ),
    FULL_SHA256(
        "SHA-256 كامل مباشر",
        "يقارن الحجم ثم يحسب بصمة SHA-256 كاملة لكل مجموعة متطابقة الحجم."
    ),
    FAST_MD5(
        "فحص MD5 سريع",
        "يقارن الحجم ثم يحسب MD5 بسرعة أعلى للملفات الكبيرة."
    ),
    SIZE_ONLY(
        "تطابق الحجم فقط (بدون Hash)",
        "يعتبر الملفات ذات الحجم المتطابق مكررة دون قراءة المحتوى."
    )
}

data class FilterRule(
    val id: String,
    val field: FilterField,
    val operator: FilterOperator,
    val value: String,
    val secondaryValue: String = "",
    val negate: Boolean = false
)

data class FilterQuery(
    val combinator: LogicalCombinator = LogicalCombinator.AND,
    val rules: List<FilterRule> = emptyList()
)

data class FilterEvaluationResult(
    val matchedFiles: List<FileEntry>,
    val duplicateGroups: Map<String, List<FileEntry>>,
    val metadataCandidateCount: Int,
    val hashedFilesCount: Int,
    val elapsedMs: Long
)

enum class FileActionType(val labelAr: String) {
    VIEW("عرض"),
    MOVE("نقل"),
    QUARANTINE("عزل مؤقت"),
    TRASH("حذف آمن (سلة)")
}

data class DryRunPreviewItem(
    val file: FileEntry,
    val resolvedTargetName: String,
    val destinationLabel: String
)

data class DryRunReport(
    val action: FileActionType,
    val items: List<DryRunPreviewItem>,
    val totalCount: Int,
    val totalBytes: Long
)

data class UndoItem(
    val originalUri: String,
    val originalParentUri: String,
    val originalName: String,
    val targetUri: String,
    val targetName: String,
    val sizeBytes: Long
)

data class UndoBatch(
    val batchId: String,
    val timestampMs: Long,
    val action: FileActionType,
    val items: List<UndoItem>
)

data class FilterPreset(
    val id: String,
    val name: String,
    val description: String,
    val query: FilterQuery
)
