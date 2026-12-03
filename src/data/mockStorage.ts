import { categoryFromExtension, FileEntry, FilterPreset } from '../types/smartfm';

const DAY_MS = 86_400_000;
const NOW = Date.now();

function makeFile(
  id: string,
  name: string,
  folderPath: string,
  sizeBytes: number,
  daysAgoModified: number,
  daysAgoCreated: number,
  daysAgoAccessed: number,
  contentSeed?: string
): FileEntry {
  const ext = name.includes('.') ? name.split('.').pop()!.toLowerCase() : '';
  return {
    id,
    name,
    folderPath,
    relativePath: folderPath ? `${folderPath}/${name}` : name,
    sizeBytes,
    modifiedAtMs: NOW - daysAgoModified * DAY_MS,
    createdAtMs: NOW - daysAgoCreated * DAY_MS,
    accessedAtMs: NOW - daysAgoAccessed * DAY_MS,
    extension: ext,
    mimeType: ext === 'pdf' ? 'application/pdf' : ext === 'mp4' ? 'video/mp4' : 'application/octet-stream',
    category: categoryFromExtension(ext),
    contentSeed,
  };
}

const MB = 1024 * 1024;

export const INITIAL_DEMO_FILES: FileEntry[] = [
  // Heavy & Old non-documents (matches Preset 1: >200MB, >60 days, NOT DOCUMENTS)
  makeFile('f1', 'vacation_4k_raw.mp4', 'Movies', 642 * MB, 95, 110, 88, 'video-vacation-raw'),
  makeFile('f2', 'android_studio_backup.tar.gz', 'Archives', 418 * MB, 120, 120, 115, 'archive-as-backup'),
  makeFile('f3', 'screen_recording_march.mkv', 'Movies', 285 * MB, 74, 74, 65, 'video-screen-march'),
  // Heavy & Old DOCUMENT (must be EXCLUDED by Preset 1!)
  makeFile('f4', 'engineering_blueprint_archive.pdf', 'Documents', 240 * MB, 85, 90, 20, 'doc-blueprint-240'),

  // Downloads duplicates / (1) / copy (matches Preset 2: inside Downloads + name contains (1) or copy)
  makeFile('f5', 'invoice_2026.pdf', 'Downloads', 4.2 * MB, 12, 12, 3, 'invoice-2026-main'),
  makeFile('f6', 'invoice_2026 (1).pdf', 'Downloads', 4.2 * MB, 10, 10, 10, 'invoice-2026-main'),
  makeFile('f7', 'setup_package_copy.apk', 'Downloads', 38.5 * MB, 18, 18, 18, 'apk-installer-v3'),
  makeFile('f8', 'setup_package.apk', 'Downloads', 38.5 * MB, 22, 22, 5, 'apk-installer-v3'),
  makeFile('f9', 'presentation_draft (1).pptx', 'Downloads', 14.8 * MB, 5, 5, 2, 'slides-draft-v1'),

  // Identical size BUT different content (to showcase SIZE_ONLY vs Hash accuracy!)
  makeFile('f10', 'camera_night_01.jpg', 'DCIM/Camera', 6.4 * MB, 9, 9, 4, 'photo-header-A:body-A'),
  makeFile('f11', 'camera_day_02.jpg', 'DCIM/Camera', 6.4 * MB, 8, 8, 8, 'photo-header-B:body-B'),
  // Same header/size, different full body (showcases Partial vs Full SHA-256)
  makeFile('f12', 'podcast_ep12.mp3', 'Music', 18.0 * MB, 40, 40, 14, 'mp3-header-X:episode-12-full'),
  makeFile('f13', 'podcast_ep13.mp3', 'Music', 18.0 * MB, 33, 33, 30, 'mp3-header-X:episode-13-full'),
  // True byte-for-byte duplicate photo in two folders
  makeFile('f14', 'receipt_scan.jpg', 'DCIM/Camera', 3.1 * MB, 15, 15, 1, 'receipt-scan-exact'),
  makeFile('f15', 'receipt_scan_backup.jpg', 'Downloads', 3.1 * MB, 14, 14, 14, 'receipt-scan-exact'),

  // Recent period files (matches Preset 3: between dates + matching extensions)
  makeFile('f16', 'q4_financial_report.pdf', 'Documents', 8.7 * MB, 6, 6, 1, 'q4-report'),
  makeFile('f17', 'contract_signed_ar.docx', 'Documents', 2.3 * MB, 11, 11, 2, 'contract-ar'),
  makeFile('f18', 'design_assets_pack.zip', 'Archives', 52.0 * MB, 19, 19, 7, 'design-pack'),
];

function formatYmd(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const DEFAULT_PRESETS: FilterPreset[] = [
  {
    id: 'heavy_old_non_docs',
    name: 'صائد الملفات الثقيلة القديمة',
    description: 'حجم > 200MB + أقدم من 60 يوماً + ليس مستنداً',
    query: {
      combinator: 'AND',
      rules: [
        { id: 'p1-r1', field: 'SIZE', operator: 'GREATER_THAN', value: '200MB' },
        { id: 'p1-r2', field: 'MODIFIED_DATE', operator: 'OLDER_THAN_DAYS', value: '60' },
        { id: 'p1-r3', field: 'CATEGORY', operator: 'NOT_IN', value: 'DOCUMENTS' },
      ],
    },
  },
  {
    id: 'duplicate_downloads',
    name: 'تنظيف التنزيلات المتكررة',
    description: 'داخل Downloads + الاسم يحتوي (1) أو copy',
    query: {
      combinator: 'AND',
      rules: [
        { id: 'p2-r1', field: 'PATH', operator: 'CONTAINS', value: 'Downloads' },
        { id: 'p2-r2', field: 'NAME', operator: 'CONTAINS', value: '(1), copy' },
      ],
    },
  },
  {
    id: 'period_collector',
    name: 'تجميع فترة محددة',
    description: 'تاريخ بين تاريخين + امتدادات مطابقة (pdf, docx, zip)',
    query: {
      combinator: 'AND',
      rules: [
        {
          id: 'p3-r1',
          field: 'MODIFIED_DATE',
          operator: 'BETWEEN',
          value: formatYmd(NOW - 25 * DAY_MS),
          secondaryValue: formatYmd(NOW),
        },
        { id: 'p3-r2', field: 'EXTENSION', operator: 'IN', value: 'pdf, docx, zip' },
      ],
    },
  },
  {
    id: 'true_duplicates',
    name: 'كشف التكرار بالـ Hash',
    description: 'يربط الحجم المتطابق ثم استراتيجية الـ Hash المختارة في الإعدادات',
    query: {
      combinator: 'AND',
      rules: [{ id: 'p4-r1', field: 'DUPLICATE', operator: 'IS_DUPLICATE', value: '' }],
    },
  },
];
