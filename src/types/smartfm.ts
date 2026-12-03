export type FileCategory = 'DOCUMENTS' | 'IMAGES' | 'VIDEO' | 'ARCHIVE' | 'AUDIO' | 'OTHER';

export const CATEGORY_LABELS: Record<FileCategory, string> = {
  DOCUMENTS: 'مستندات',
  IMAGES: 'صور',
  VIDEO: 'فيديو',
  ARCHIVE: 'أرشيف',
  AUDIO: 'صوتيات',
  OTHER: 'أخرى',
};

export const CATEGORY_EXTENSIONS: Record<Exclude<FileCategory, 'OTHER'>, string[]> = {
  DOCUMENTS: ['pdf', 'doc', 'docx', 'txt', 'rtf', 'xls', 'xlsx', 'ppt', 'pptx', 'csv', 'md', 'odt'],
  IMAGES: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'heic', 'svg'],
  VIDEO: ['mp4', 'mkv', 'mov', 'avi', 'webm', '3gp', 'flv'],
  ARCHIVE: ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'apk'],
  AUDIO: ['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac'],
};

export function categoryFromExtension(ext: string): FileCategory {
  const clean = ext.toLowerCase().replace(/^\./, '');
  for (const [cat, list] of Object.entries(CATEGORY_EXTENSIONS)) {
    if (list.includes(clean)) return cat as FileCategory;
  }
  return 'OTHER';
}

export interface FileEntry {
  id: string;
  name: string;
  folderPath: string;
  relativePath: string;
  sizeBytes: number;
  modifiedAtMs: number;
  createdAtMs: number;
  accessedAtMs: number;
  extension: string;
  mimeType: string;
  category: FileCategory;
  contentSeed?: string;
  nativeFile?: File;
}

export type FilterField =
  | 'SIZE'
  | 'MODIFIED_DATE'
  | 'CREATED_DATE'
  | 'ACCESSED_DATE'
  | 'EXTENSION'
  | 'CATEGORY'
  | 'NAME'
  | 'PATH'
  | 'DUPLICATE';

export const FIELD_LABELS: Record<FilterField, string> = {
  SIZE: 'الحجم',
  MODIFIED_DATE: 'تاريخ التعديل',
  CREATED_DATE: 'تاريخ الإنشاء',
  ACCESSED_DATE: 'تاريخ الوصول',
  EXTENSION: 'الامتداد',
  CATEGORY: 'الفئة',
  NAME: 'الاسم',
  PATH: 'المسار',
  DUPLICATE: 'التكرار',
};

export type FilterOperator =
  | 'GREATER_THAN'
  | 'LESS_THAN'
  | 'BEFORE'
  | 'AFTER'
  | 'BETWEEN'
  | 'OLDER_THAN_DAYS'
  | 'IN'
  | 'NOT_IN'
  | 'CONTAINS'
  | 'STARTS_WITH'
  | 'REGEX'
  | 'IS_DUPLICATE';

export const OPERATOR_LABELS: Record<FilterOperator, string> = {
  GREATER_THAN: 'أكبر من',
  LESS_THAN: 'أصغر من',
  BEFORE: 'قبل تاريخ',
  AFTER: 'بعد تاريخ',
  BETWEEN: 'بين تاريخين',
  OLDER_THAN_DAYS: 'أقدم من (يوم)',
  IN: 'يطابق / ضمن',
  NOT_IN: 'يستبعد',
  CONTAINS: 'يحتوي',
  STARTS_WITH: 'يبدأ بـ',
  REGEX: 'تعبير نمطي Regex',
  IS_DUPLICATE: 'ملف مكرر',
};

export function operatorsForField(field: FilterField): FilterOperator[] {
  switch (field) {
    case 'SIZE':
      return ['GREATER_THAN', 'LESS_THAN'];
    case 'MODIFIED_DATE':
    case 'CREATED_DATE':
    case 'ACCESSED_DATE':
      return ['OLDER_THAN_DAYS', 'BEFORE', 'AFTER', 'BETWEEN'];
    case 'EXTENSION':
    case 'CATEGORY':
      return ['IN', 'NOT_IN'];
    case 'NAME':
    case 'PATH':
      return ['CONTAINS', 'STARTS_WITH', 'REGEX', 'NOT_IN'];
    case 'DUPLICATE':
      return ['IS_DUPLICATE'];
  }
}

export type LogicalCombinator = 'AND' | 'OR';

export type DuplicateStrategy =
  | 'PARTIAL_THEN_FULL_SHA256'
  | 'FULL_SHA256'
  | 'FAST_MD5'
  | 'SIZE_ONLY';

export const DUPLICATE_STRATEGY_META: Record<
  DuplicateStrategy,
  { label: string; badge: string; description: string }
> = {
  PARTIAL_THEN_FULL_SHA256: {
    label: 'فحص جزئي ثم SHA-256 كامل',
    badge: 'Partial + SHA-256',
    description: 'يقارن الحجم أولاً، ثم أول وآخر 64KB من الملف، ثم SHA-256 كامل للمرشحين فقط.',
  },
  FULL_SHA256: {
    label: 'SHA-256 كامل مباشر',
    badge: 'Full SHA-256',
    description: 'يقارن الحجم أولاً ثم يحسب بصمة SHA-256 كاملة لكل مجموعة متطابقة الحجم.',
  },
  FAST_MD5: {
    label: 'فحص MD5 سريع',
    badge: 'Fast MD5',
    description: 'يقارن الحجم أولاً ثم يحسب بصمة MD5 بسرعة عالية للملفات الكبيرة.',
  },
  SIZE_ONLY: {
    label: 'تطابق الحجم فقط (بدون Hash)',
    badge: 'Size Only',
    description: 'يعدّ الملفات متطابقة الحجم مكررة فوراً دون قراءة المحتوى (الأسرع، دقة تقريبية).',
  },
};

export interface FilterRule {
  id: string;
  field: FilterField;
  operator: FilterOperator;
  value: string;
  secondaryValue?: string;
  negate?: boolean;
}

export interface FilterQuery {
  combinator: LogicalCombinator;
  rules: FilterRule[];
}

export interface FilterEvaluationResult {
  matchedFiles: FileEntry[];
  duplicateGroups: Record<string, FileEntry[]>;
  metadataCandidateCount: number;
  hashedFilesCount: number;
  elapsedMs: number;
}

export type FileActionType = 'VIEW' | 'MOVE' | 'QUARANTINE' | 'TRASH';

export const ACTION_LABELS: Record<FileActionType, string> = {
  VIEW: 'عرض',
  MOVE: 'نقل',
  QUARANTINE: 'عزل مؤقت',
  TRASH: 'سلة داخلية',
};

export interface DryRunPreviewItem {
  file: FileEntry;
  resolvedTargetName: string;
  destinationFolder: string;
}

export interface DryRunReport {
  action: FileActionType;
  items: DryRunPreviewItem[];
  totalCount: number;
  totalBytes: number;
  targetFolder: string;
}

export interface UndoItem {
  fileId: string;
  originalFolder: string;
  originalName: string;
  targetFolder: string;
  targetName: string;
  sizeBytes: number;
}

export interface UndoBatch {
  batchId: string;
  timestampMs: number;
  action: FileActionType;
  items: UndoItem[];
}

export interface FilterPreset {
  id: string;
  name: string;
  description: string;
  query: FilterQuery;
}
