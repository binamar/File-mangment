import React, { useMemo, useState } from 'react';
import {
  CATEGORY_LABELS,
  FileActionType,
  FileEntry,
} from '../types/smartfm';
import { formatBytes } from '../engine/smartFilterEngine';
import {
  Eye,
  FolderInput,
  FolderOpen,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';

interface FileBrowserTableProps {
  files: FileEntry[];
  duplicateGroups: Record<string, FileEntry[]>;
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onSelectAll: (ids: string[]) => void;
  onClearSelection: () => void;
  onTriggerAction: (action: FileActionType, targetFolder?: string) => void;
}

export const FileBrowserTable: React.FC<FileBrowserTableProps> = ({
  files,
  duplicateGroups,
  selectedIds,
  onToggleSelect,
  onSelectAll,
  onClearSelection,
  onTriggerAction,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [folderFilter, setFolderFilter] = useState<string>('ALL');
  const [moveDestination, setMoveDestination] = useState('Archives/Sorted');
  const [showMoveInput, setShowMoveInput] = useState(false);
  const [viewedFile, setViewedFile] = useState<FileEntry | null>(null);

  const folders = useMemo(() => {
    const set = new Set<string>();
    files.forEach((f) => {
      if (f.folderPath) set.add(f.folderPath);
    });
    return ['ALL', ...Array.from(set).sort()];
  }, [files]);

  const visibleFiles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return files.filter((f) => {
      if (folderFilter !== 'ALL' && f.folderPath !== folderFilter) return false;
      if (q && !f.name.toLowerCase().includes(q) && !f.relativePath.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [files, folderFilter, searchTerm]);

  const visibleIds = useMemo(() => visibleFiles.map((f) => f.id), [visibleFiles]);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));

  const dupGroupEntries = Object.entries(duplicateGroups);
  const targetCount = selectedIds.size > 0 ? selectedIds.size : visibleFiles.length;
  const totalBytes = useMemo(() => {
    const pool = selectedIds.size > 0 ? files.filter((f) => selectedIds.has(f.id)) : visibleFiles;
    return pool.reduce((sum, f) => sum + f.sizeBytes, 0);
  }, [files, selectedIds, visibleFiles]);

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      {/* Toolbar */}
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="بحث سريع في النتائج..."
                className="w-full h-10 pr-9 pl-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-x-auto max-w-full">
              {folders.map((folder) => (
                <button
                  key={folder}
                  type="button"
                  onClick={() => setFolderFilter(folder)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    folderFilter === folder
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {folder === 'ALL' ? 'كل المجلدات' : folder}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums ml-2">
              {targetCount} ملف · <span className="font-mono">{formatBytes(totalBytes)}</span>
            </span>

            <button
              type="button"
              disabled={targetCount === 0}
              onClick={() => setShowMoveInput((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <FolderInput className="w-3.5 h-3.5" />
              <span>نقل</span>
            </button>

            <button
              type="button"
              disabled={targetCount === 0}
              onClick={() => onTriggerAction('QUARANTINE')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>عزل مؤقت</span>
            </button>

            <button
              type="button"
              disabled={targetCount === 0}
              onClick={() => onTriggerAction('TRASH')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>سلة داخلية</span>
            </button>
          </div>
        </div>

        {showMoveInput && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-600 dark:text-slate-400">المجلد الهدف:</span>
            <input
              type="text"
              value={moveDestination}
              onChange={(e) => setMoveDestination(e.target.value)}
              className="flex-1 min-w-[200px] h-9 px-3 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              dir="ltr"
            />
            <button
              type="button"
              onClick={() => {
                setShowMoveInput(false);
                onTriggerAction('MOVE', moveDestination.trim() || 'Archives/Sorted');
              }}
              className="h-9 px-4 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              معاينة النقل (Dry Run)
            </button>
          </div>
        )}

        {dupGroupEntries.length > 0 && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 space-y-1">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              مجموعات التكرار المكتشفة ({dupGroupEntries.length}):
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {dupGroupEntries.map(([sig, group]) => (
                <span key={sig} className="font-mono text-[11px] text-slate-500 dark:text-slate-400" dir="ltr">
                  {sig} ({group.length} files)
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* File Table */}
      {visibleFiles.length === 0 ? (
        <div className="py-12 px-4 text-center space-y-2">
          <FolderOpen className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            لا توجد ملفات مطابقة للشروط الحالية
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            جرّب تعديل القواعد، تغيير المجلد المحدد، أو إعادة ضبط الفلاتر.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 text-xs text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-4 w-10">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={() =>
                      allVisibleSelected ? onClearSelection() : onSelectAll(visibleIds)
                    }
                    aria-label="تحديد جميع الملفات الظاهرة"
                    className="rounded border-slate-300 text-blue-600"
                  />
                </th>
                <th className="py-2.5 px-3 font-medium">الملف والبيانات الوصفية</th>
                <th className="py-2.5 px-3 font-medium hidden sm:table-cell">المسار</th>
                <th className="py-2.5 px-3 font-medium text-left">الحجم</th>
                <th className="py-2.5 px-3 font-medium text-left hidden md:table-cell">تاريخ التعديل</th>
                <th className="py-2.5 px-4 font-medium text-left w-16">عرض</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {visibleFiles.map((file) => {
                const selected = selectedIds.has(file.id);
                return (
                  <tr
                    key={file.id}
                    onClick={() => onToggleSelect(file.id)}
                    className={`cursor-pointer transition-colors ${
                      selected
                        ? 'bg-blue-50/50 dark:bg-blue-950/20'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-2.5 px-4" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => onToggleSelect(file.id)}
                        aria-label={`تحديد ${file.name}`}
                        className="rounded border-slate-300 text-blue-600"
                      />
                    </td>
                    <td className="py-2.5 px-3 min-w-[200px]">
                      <div className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-[260px] sm:max-w-md">
                        {file.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        <span>{CATEGORY_LABELS[file.category]}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono uppercase">{file.extension || 'file'}</span>
                        <span className="sm:hidden" aria-hidden="true"> · </span>
                        <span className="sm:hidden font-mono">{file.folderPath}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-500 dark:text-slate-400 hidden sm:table-cell" dir="ltr">
                      {file.folderPath || '/'}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-800 dark:text-slate-200 text-left whitespace-nowrap">
                      {formatBytes(file.sizeBytes)}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500 dark:text-slate-400 text-left whitespace-nowrap hidden md:table-cell">
                      {new Date(file.modifiedAtMs).toISOString().slice(0, 10)}
                    </td>
                    <td className="py-2.5 px-4 text-left" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => setViewedFile(file)}
                        className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        title="عرض التفاصيل"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* File Details / View Modal */}
      {viewedFile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {viewedFile.name}
              </h3>
              <button
                type="button"
                onClick={() => setViewedFile(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="text-slate-500 dark:text-slate-400">المسار النسبي</dt>
                <dd className="font-mono text-slate-900 dark:text-slate-100 mt-0.5 break-all" dir="ltr">
                  {viewedFile.relativePath}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">الحجم</dt>
                <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                  {formatBytes(viewedFile.sizeBytes)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">الفئة والامتداد</dt>
                <dd className="text-slate-900 dark:text-slate-100 mt-0.5">
                  {CATEGORY_LABELS[viewedFile.category]} · .{viewedFile.extension}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">تاريخ التعديل</dt>
                <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                  {new Date(viewedFile.modifiedAtMs).toLocaleDateString('ar-EG')}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">تاريخ الإنشاء</dt>
                <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                  {new Date(viewedFile.createdAtMs).toLocaleDateString('ar-EG')}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">آخر وصول</dt>
                <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                  {new Date(viewedFile.accessedAtMs).toLocaleDateString('ar-EG')}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}
    </section>
  );
};
