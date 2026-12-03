import React from 'react';
import { ACTION_LABELS, FileEntry, UndoBatch } from '../types/smartfm';
import { formatBytes } from '../engine/smartFilterEngine';
import { ArchiveRestore, ShieldAlert, Trash2, Undo2 } from 'lucide-react';

interface UndoLogPanelProps {
  batches: UndoBatch[];
  vaultFiles: FileEntry[];
  onUndoLast: () => void;
  onUndoBatch: (batchId: string) => void;
}

export const UndoLogPanel: React.FC<UndoLogPanelProps> = ({
  batches,
  vaultFiles,
  onUndoLast,
  onUndoBatch,
}) => {
  const trashFiles = vaultFiles.filter((f) => f.folderPath.includes('.trash'));
  const quarantineFiles = vaultFiles.filter((f) => f.folderPath.includes('.quarantine'));

  return (
    <div className="space-y-6">
      {/* Vault Overview */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Trash2 className="w-4 h-4 text-red-600 dark:text-red-400" />
              <span>السلة الداخلية (.smartfm_vault/.trash)</span>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {trashFiles.length} ملف · {formatBytes(trashFiles.reduce((s, f) => s + f.sizeBytes, 0))}
            </span>
          </div>
          {trashFiles.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">السلة الداخلية فارغة.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {trashFiles.map((f) => (
                <li key={f.id} className="py-1.5 flex items-center justify-between gap-2">
                  <span className="truncate text-slate-800 dark:text-slate-200">{f.name}</span>
                  <span className="font-mono tabular-nums text-slate-500 shrink-0">{formatBytes(f.sizeBytes)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>العزل المؤقت (.smartfm_vault/.quarantine)</span>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {quarantineFiles.length} ملف · {formatBytes(quarantineFiles.reduce((s, f) => s + f.sizeBytes, 0))}
            </span>
          </div>
          {quarantineFiles.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">لا توجد ملفات معزولة حالياً.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {quarantineFiles.map((f) => (
                <li key={f.id} className="py-1.5 flex items-center justify-between gap-2">
                  <span className="truncate text-slate-800 dark:text-slate-200">{f.name}</span>
                  <span className="font-mono tabular-nums text-slate-500 shrink-0">{formatBytes(f.sizeBytes)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Undo Batches + JSON */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                سجل عمليات التراجع
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                كل عملية نقل أو عزل أو حذف آمن تُحفظ مع المسار الأصلي والجديد للاستعادة بنقرة واحدة.
              </p>
            </div>
            <button
              type="button"
              onClick={onUndoLast}
              disabled={batches.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
            >
              <Undo2 className="w-4 h-4" />
              <span>تراجع عن آخر عملية</span>
            </button>
          </div>

          {batches.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              لا توجد عمليات مسجلة بعد. نفّذ أي إجراء نقل أو عزل أو حذف آمن من المتصفح ليظهر هنا.
            </div>
          ) : (
            <div className="space-y-2.5">
              {[...batches].reverse().map((batch) => (
                <div
                  key={batch.batchId}
                  className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                      <strong className="text-slate-900 dark:text-slate-100">
                        {ACTION_LABELS[batch.action]}
                      </strong>
                      <span aria-hidden="true"> · </span>
                      <span>{batch.items.length} ملف</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono text-slate-500">
                        {new Date(batch.timestampMs).toLocaleString('ar-EG')}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onUndoBatch(batch.batchId)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                    >
                      <ArchiveRestore className="w-3.5 h-3.5" />
                      <span>تراجع</span>
                    </button>
                  </div>
                  <div className="space-y-1 text-xs font-mono text-slate-500 dark:text-slate-400" dir="ltr">
                    {batch.items.map((it, i) => (
                      <div key={i} className="truncate">
                        {it.originalFolder}/{it.originalName} ← {it.targetFolder}/{it.targetName}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            محتوى ملف undo_log.json
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono" dir="ltr">
            .smartfm_vault/undo_log.json
          </p>
          <pre
            dir="ltr"
            className="text-xs font-mono p-3 rounded-lg bg-slate-950 text-slate-200 overflow-auto max-h-96 border border-slate-800"
          >
            {JSON.stringify(batches, null, 2)}
          </pre>
        </div>
      </div>
    </div>
  );
};
