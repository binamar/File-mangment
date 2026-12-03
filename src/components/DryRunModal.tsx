import React from 'react';
import { ACTION_LABELS, DryRunReport } from '../types/smartfm';
import { formatBytes } from '../engine/smartFilterEngine';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';

interface DryRunModalProps {
  report: DryRunReport | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export const DryRunModal: React.FC<DryRunModalProps> = ({ report, onCancel, onConfirm }) => {
  if (!report) return null;

  const isDestructive = report.action === 'TRASH';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dry-run-title"
    >
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <AlertTriangle
              className={`w-5 h-5 ${isDestructive ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'}`}
            />
            <div>
              <h3 id="dry-run-title" className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                معاينة إلزامية قبل التنفيذ (Dry Run)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                تحقق من الملفات المتأثرة وإعادة التسمية التلقائية قبل تطبيق التغيير.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-slate-700 dark:text-slate-300 tabular-nums">
            <span>الإجراء: <strong className="text-slate-900 dark:text-slate-100">{ACTION_LABELS[report.action]}</strong></span>
            <span aria-hidden="true">·</span>
            <span>عدد الملفات: <strong className="text-slate-900 dark:text-slate-100">{report.totalCount}</strong></span>
            <span aria-hidden="true">·</span>
            <span>الحجم الإجمالي: <strong className="text-slate-900 dark:text-slate-100 font-mono">{formatBytes(report.totalBytes)}</strong></span>
          </div>
          <div className="text-xs font-mono text-slate-500 dark:text-slate-400" dir="ltr">
            {report.targetFolder}
          </div>
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {report.items.map((item) => {
            const renamed = item.resolvedTargetName !== item.file.name;
            return (
              <div key={item.file.id} className="px-5 py-3 flex items-center justify-between gap-4 text-xs">
                <div className="min-w-0 space-y-0.5">
                  <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                    {item.file.name}
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 font-mono truncate" dir="ltr">
                    {item.file.relativePath} → {item.destinationFolder}/{item.resolvedTargetName}
                  </div>
                  {renamed && (
                    <div className="text-[11px] text-amber-600 dark:text-amber-400">
                      تعارض اسم: ستتم إعادة التسمية تلقائياً منعاً للاستبدال
                    </div>
                  )}
                </div>
                <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                  {formatBytes(item.file.sizeBytes)}
                </span>
              </div>
            );
          })}
        </div>

        <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            إلغاء
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg text-white transition-colors ${
              isDestructive ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>تأكيد تنفيذ {ACTION_LABELS[report.action]}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
