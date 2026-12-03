import React, { useMemo, useState } from 'react';
import { ANDROID_WORKSPACE_FILES, WorkspaceSourceFile } from '../data/androidWorkspaceFiles';
import { buildZipBlob } from '../utils/zipExport';
import { Check, Copy, Download, FileCode2, FolderTree } from 'lucide-react';

export const AndroidWorkspacePanel: React.FC = () => {
  const [selectedPath, setSelectedPath] = useState<string>(ANDROID_WORKSPACE_FILES[0].path);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const selectedFile: WorkspaceSourceFile = useMemo(
    () => ANDROID_WORKSPACE_FILES.find((f) => f.path === selectedPath) ?? ANDROID_WORKSPACE_FILES[0],
    [selectedPath]
  );

  const sections = useMemo(() => {
    const groups = new Map<string, WorkspaceSourceFile[]>();
    for (const file of ANDROID_WORKSPACE_FILES) {
      const list = groups.get(file.section) ?? [];
      list.push(file);
      groups.set(file.section, list);
    }
    return Array.from(groups.entries());
  }, []);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(selectedFile.content);
    setCopiedPath(selectedFile.path);
    setTimeout(() => setCopiedPath(null), 1800);
  };

  const handleDownloadZip = () => {
    const blob = buildZipBlob(
      ANDROID_WORKSPACE_FILES.map((f) => ({ path: f.path, content: f.content }))
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'smartfm-android-kotlin.zip';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Quick Android Studio Launch Guide */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            مشروع أندرويد الكامل (Kotlin + Jetpack Compose + DataStore + SAF)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            جميع الملفات محفوظة فعلياً داخل مجلد <span className="font-mono">android/</span> في مساحة العمل وجاهزة للفتح في Android Studio والتشغيل مباشرة على هاتفك.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadZip}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>تحميل المشروع كاملاً (.zip)</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* File Tree */}
        <aside className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-4 max-h-[640px] overflow-y-auto">
          <div className="flex items-center gap-2 px-2 pt-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
            <FolderTree className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>هيكل ملفات المشروع ({ANDROID_WORKSPACE_FILES.length})</span>
          </div>

          {sections.map(([sectionName, files]) => (
            <div key={sectionName} className="space-y-1">
              <div className="px-2 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                {sectionName}
              </div>
              {files.map((file) => {
                const fileName = file.path.split('/').pop();
                const isSelected = file.path === selectedFile.path;
                return (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => setSelectedPath(file.path)}
                    className={`w-full text-right px-2.5 py-2 rounded-lg text-xs transition-colors flex items-center gap-2 ${
                      isSelected
                        ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-medium'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <FileCode2 className="w-3.5 h-3.5 shrink-0 opacity-75" />
                    <span className="truncate font-mono" dir="ltr">
                      {fileName}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </aside>

        {/* Source Viewer */}
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <div className="text-xs font-mono text-slate-900 dark:text-slate-100 truncate" dir="ltr">
                {selectedFile.path}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {selectedFile.summary}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              {copiedPath === selectedFile.path ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>تم النسخ</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>نسخ الكود</span>
                </>
              )}
            </button>
          </div>

          <pre
            dir="ltr"
            className="flex-1 p-4 text-xs font-mono leading-relaxed bg-slate-950 text-slate-200 overflow-auto max-h-[580px]"
          >
            {selectedFile.content}
          </pre>
        </div>
      </div>
    </div>
  );
};
