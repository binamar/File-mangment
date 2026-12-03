import { useEffect, useState } from 'react';
import {
  ACTION_LABELS,
  categoryFromExtension,
  DryRunReport,
  DUPLICATE_STRATEGY_META,
  DuplicateStrategy,
  FileActionType,
  FileEntry,
  FilterEvaluationResult,
  FilterPreset,
  FilterQuery,
  FilterRule,
  LogicalCombinator,
  UndoBatch,
  UndoItem,
} from './types/smartfm';
import { DEFAULT_PRESETS, INITIAL_DEMO_FILES } from './data/mockStorage';
import { evaluateFilterEngine, resolveUniqueName } from './engine/smartFilterEngine';
import { ANDROID_WORKSPACE_FILES } from './data/androidWorkspaceFiles';
import { buildZipBlob } from './utils/zipExport';
import { RuleBuilderPanel } from './components/RuleBuilderPanel';
import { FileBrowserTable } from './components/FileBrowserTable';
import { DryRunModal } from './components/DryRunModal';
import { UndoLogPanel } from './components/UndoLogPanel';
import { SettingsPanel } from './components/SettingsPanel';
import { AndroidWorkspacePanel } from './components/AndroidWorkspacePanel';
import {
  Code2,
  Download,
  Filter,
  FolderOpen,
  History,
  RotateCcw,
  Settings,
  Undo2,
} from 'lucide-react';

type ActiveView = 'workspace' | 'undo' | 'settings' | 'android';

const STORAGE_KEYS = {
  STRATEGY: 'smartfm_duplicate_strategy',
  PRESETS: 'smartfm_presets_json',
  DARK: 'smartfm_dark_mode',
};

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('workspace');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    return localStorage.getItem(STORAGE_KEYS.DARK) === 'true';
  });

  // Persisted Duplicate Detection Strategy (mirrors Android Preferences DataStore)
  const [duplicateStrategy, setDuplicateStrategy] = useState<DuplicateStrategy>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.STRATEGY) as DuplicateStrategy | null;
    return saved && saved in DUPLICATE_STRATEGY_META ? saved : 'PARTIAL_THEN_FULL_SHA256';
  });

  const [presets, setPresets] = useState<FilterPreset[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.PRESETS);
      if (raw) {
        const parsed = JSON.parse(raw) as FilterPreset[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore invalid JSON
    }
    return DEFAULT_PRESETS;
  });

  const [files, setFiles] = useState<FileEntry[]>(INITIAL_DEMO_FILES);
  const [vaultFiles, setVaultFiles] = useState<FileEntry[]>([]);
  const [sourceLabel, setSourceLabel] = useState<string>('ذاكرة أندرويد التجريبية (SAF Root)');
  const [isRealLocalMode, setIsRealLocalMode] = useState<boolean>(false);

  const [query, setQuery] = useState<FilterQuery>({ combinator: 'AND', rules: [] });
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<FilterEvaluationResult>({
    matchedFiles: INITIAL_DEMO_FILES,
    duplicateGroups: {},
    metadataCandidateCount: INITIAL_DEMO_FILES.length,
    hashedFilesCount: 0,
    elapsedMs: 0,
  });

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [pendingDryRun, setPendingDryRun] = useState<DryRunReport | null>(null);
  const [undoBatches, setUndoBatches] = useState<UndoBatch[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem(STORAGE_KEYS.DARK, String(darkMode));
  }, [darkMode]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.STRATEGY, duplicateStrategy);
  }, [duplicateStrategy]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.PRESETS, JSON.stringify(presets));
  }, [presets]);

  // Re-evaluate filter engine whenever files, query, or DataStore DuplicateStrategy changes
  useEffect(() => {
    let cancelled = false;
    evaluateFilterEngine(files, query, duplicateStrategy).then((res) => {
      if (!cancelled) setEvaluation(res);
    });
    return () => {
      cancelled = true;
    };
  }, [files, query, duplicateStrategy]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 4000);
  };

  const handleDownloadAndroidZip = () => {
    const blob = buildZipBlob(
      ANDROID_WORKSPACE_FILES.map((f) => ({ path: f.path, content: f.content }))
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'smartfm-android-kotlin.zip';
    a.click();
    URL.revokeObjectURL(url);
    showNotice('تم تنزيل حزمة مشروع أندرويد كاملة بصيغة ZIP.');
  };

  const handlePickLocalBrowserFolder = async () => {
    const picker = (window as unknown as { showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle> })
      .showDirectoryPicker;
    if (!picker) {
      showNotice('متصفحك الحالي لا يدعم اختيار المجلدات مباشرة؛ تستمر المعاينة على الذاكرة التجريبية.');
      return;
    }

    try {
      const rootHandle = await picker();
      const scanned: FileEntry[] = [];
      const walk = async (dir: FileSystemDirectoryHandle, prefix: string) => {
        for await (const [name, handle] of (dir as unknown as AsyncIterable<[string, FileSystemHandle]>)) {
          if (name === '.smartfm_vault') continue;
          const rel = prefix ? `${prefix}/${name}` : name;
          if (handle.kind === 'directory') {
            await walk(handle as FileSystemDirectoryHandle, rel);
          } else {
            const file = await (handle as FileSystemFileHandle).getFile();
            const ext = name.includes('.') ? name.split('.').pop()!.toLowerCase() : '';
            scanned.push({
              id: `local-${rel}`,
              name,
              folderPath: prefix,
              relativePath: rel,
              sizeBytes: file.size,
              modifiedAtMs: file.lastModified,
              createdAtMs: file.lastModified,
              accessedAtMs: file.lastModified,
              extension: ext,
              mimeType: file.type || 'application/octet-stream',
              category: categoryFromExtension(ext),
              nativeFile: file,
            });
          }
        }
      };

      await walk(rootHandle, '');
      setFiles(scanned);
      setVaultFiles([]);
      setSelectedIds(new Set());
      setIsRealLocalMode(true);
      setSourceLabel(`مجلد محلي: ${rootHandle.name}`);
      showNotice(`تم فحص ${scanned.length} ملف محلي بنجاح.`);
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        showNotice('تعذر فتح المجلد داخل نافذة المعاينة المقيدة؛ تستمر المعاينة على الذاكرة التجريبية.');
      }
    }
  };

  const handleResetDemoStorage = () => {
    setFiles(INITIAL_DEMO_FILES);
    setVaultFiles([]);
    setUndoBatches([]);
    setSelectedIds(new Set());
    setIsRealLocalMode(false);
    setSourceLabel('ذاكرة أندرويد التجريبية (SAF Root)');
    showNotice('تمت استعادة ملفات المعاينة الافتراضية.');
  };

  const handleTriggerAction = (action: FileActionType, customTargetFolder?: string) => {
    const targets =
      selectedIds.size > 0
        ? evaluation.matchedFiles.filter((f) => selectedIds.has(f.id))
        : evaluation.matchedFiles;
    if (targets.length === 0) return;

    const targetFolder =
      action === 'TRASH'
        ? '.smartfm_vault/.trash'
        : action === 'QUARANTINE'
          ? '.smartfm_vault/.quarantine'
          : customTargetFolder || 'Archives/Sorted';

    const existingNames = new Set(
      [...files, ...vaultFiles]
        .filter((f) => f.folderPath === targetFolder)
        .map((f) => f.name)
    );

    const items = targets.map((file) => {
      const resolved = resolveUniqueName(file.name, existingNames);
      existingNames.add(resolved);
      return {
        file,
        resolvedTargetName: resolved,
        destinationFolder: targetFolder,
      };
    });

    setPendingDryRun({
      action,
      items,
      totalCount: items.length,
      totalBytes: items.reduce((s, it) => s + it.file.sizeBytes, 0),
      targetFolder,
    });
  };

  const handleConfirmDryRun = () => {
    if (!pendingDryRun) return;
    const movingIds = new Set(pendingDryRun.items.map((it) => it.file.id));
    const isVaultTarget = pendingDryRun.action === 'TRASH' || pendingDryRun.action === 'QUARANTINE';

    const updatedFiles: FileEntry[] = [];
    const newlyVaulted: FileEntry[] = [];
    const undoItems: UndoItem[] = [];

    for (const file of files) {
      if (!movingIds.has(file.id)) {
        updatedFiles.push(file);
        continue;
      }
      const previewItem = pendingDryRun.items.find((it) => it.file.id === file.id)!;
      const movedFile: FileEntry = {
        ...file,
        name: previewItem.resolvedTargetName,
        folderPath: previewItem.destinationFolder,
        relativePath: `${previewItem.destinationFolder}/${previewItem.resolvedTargetName}`,
      };
      if (isVaultTarget) {
        newlyVaulted.push(movedFile);
      } else {
        updatedFiles.push(movedFile);
      }
      undoItems.push({
        fileId: file.id,
        originalFolder: file.folderPath,
        originalName: file.name,
        targetFolder: previewItem.destinationFolder,
        targetName: previewItem.resolvedTargetName,
        sizeBytes: file.sizeBytes,
      });
    }

    setFiles(updatedFiles);
    if (newlyVaulted.length > 0) {
      setVaultFiles((prev) => [...prev, ...newlyVaulted]);
    }
    setUndoBatches((prev) => [
      ...prev,
      {
        batchId: `batch-${Date.now()}`,
        timestampMs: Date.now(),
        action: pendingDryRun.action,
        items: undoItems,
      },
    ]);
    setSelectedIds(new Set());
    showNotice(`تم تنفيذ ${ACTION_LABELS[pendingDryRun.action]} على ${undoItems.length} ملف مع حفظ سجل التراجع.`);
    setPendingDryRun(null);
  };

  const handleUndoBatch = (batchId?: string) => {
    if (undoBatches.length === 0) return;
    const targetBatch = batchId
      ? undoBatches.find((b) => b.batchId === batchId)
      : undoBatches[undoBatches.length - 1];
    if (!targetBatch) return;

    const itemById = new Map(targetBatch.items.map((it) => [it.fileId, it]));
    const restoredFromVault: FileEntry[] = [];

    setVaultFiles((prev) =>
      prev.filter((vf) => {
        if (itemById.has(vf.id)) {
          const item = itemById.get(vf.id)!;
          restoredFromVault.push({
            ...vf,
            name: item.originalName,
            folderPath: item.originalFolder,
            relativePath: item.originalFolder ? `${item.originalFolder}/${item.originalName}` : item.originalName,
          });
          return false;
        }
        return true;
      })
    );

    setFiles((prev) => {
      const updated = prev.map((f) => {
        const item = itemById.get(f.id);
        if (!item) return f;
        return {
          ...f,
          name: item.originalName,
          folderPath: item.originalFolder,
          relativePath: item.originalFolder ? `${item.originalFolder}/${item.originalName}` : item.originalName,
        };
      });
      return [...updated, ...restoredFromVault];
    });

    setUndoBatches((prev) => prev.filter((b) => b.batchId !== targetBatch.batchId));
    showNotice(`تم التراجع بنجاح واستعادة ${targetBatch.items.length} ملف إلى مساره الأصلي.`);
  };

  const navItems: Array<{ id: ActiveView; label: string }> = [
    { id: 'workspace', label: 'المتصفح والقواعد' },
    { id: 'undo', label: 'سجل التراجع' },
    { id: 'settings', label: 'الإعدادات والصلاحيات' },
    { id: 'android', label: 'كود Android' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-20 md:pb-8">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveView('workspace')}
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            SmartFM
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-400">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeView === item.id
                    ? 'border-blue-600 text-slate-900 dark:text-slate-100'
                    : 'border-transparent hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleDownloadAndroidZip}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>مشروع Android</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Workspace Control Bar (below top bar) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              مدير الملفات الخفيف بالفرز الذكي
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              <span>{sourceLabel}</span>
              <span aria-hidden="true"> · </span>
              <span>استراتيجية التكرار: {DUPLICATE_STRATEGY_META[duplicateStrategy].label}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {undoBatches.length > 0 && (
              <button
                type="button"
                onClick={() => handleUndoBatch()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>تراجع ({undoBatches[undoBatches.length - 1].items.length})</span>
              </button>
            )}

            <button
              type="button"
              onClick={handlePickLocalBrowserFolder}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>فحص مجلد من جهازك</span>
            </button>

            {(isRealLocalMode || undoBatches.length > 0) && (
              <button
                type="button"
                onClick={handleResetDemoStorage}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>إعادة التهيئة</span>
              </button>
            )}
          </div>
        </div>

        {notice && (
          <div className="px-4 py-2.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 text-xs text-blue-900 dark:text-blue-200">
            {notice}
          </div>
        )}

        {activeView === 'workspace' && (
          <div className="space-y-5">
            <RuleBuilderPanel
              query={query}
              totalFilesCount={files.length}
              evaluation={evaluation}
              duplicateStrategy={duplicateStrategy}
              presets={presets}
              activePresetId={activePresetId}
              onCombinatorChange={(combinator: LogicalCombinator) => {
                setActivePresetId(null);
                setQuery((q) => ({ ...q, combinator }));
              }}
              onAddRule={(rule: FilterRule) => {
                setActivePresetId(null);
                setQuery((q) => ({ ...q, rules: [...q.rules, rule] }));
              }}
              onRemoveRule={(ruleId: string) => {
                setActivePresetId(null);
                setQuery((q) => ({ ...q, rules: q.rules.filter((r) => r.id !== ruleId) }));
              }}
              onClearRules={() => {
                setActivePresetId(null);
                setQuery({ combinator: 'AND', rules: [] });
              }}
              onApplyPreset={(preset: FilterPreset) => {
                setActivePresetId(preset.id);
                setQuery(preset.query);
                setSelectedIds(new Set());
              }}
              onSavePreset={(preset: FilterPreset) => {
                setPresets((prev) => {
                  const idx = prev.findIndex((p) => p.id === preset.id);
                  if (idx >= 0) {
                    const next = [...prev];
                    next[idx] = preset;
                    return next;
                  }
                  return [...prev, preset];
                });
                setActivePresetId(preset.id);
                showNotice(`تم حفظ القالب "${preset.name}" بصيغة JSON.`);
              }}
              onDeletePreset={(id: string) => {
                setPresets((prev) => prev.filter((p) => p.id !== id));
                if (activePresetId === id) setActivePresetId(null);
              }}
            />

            <FileBrowserTable
              files={evaluation.matchedFiles}
              duplicateGroups={evaluation.duplicateGroups}
              selectedIds={selectedIds}
              onToggleSelect={(id) =>
                setSelectedIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(id)) next.delete(id);
                  else next.add(id);
                  return next;
                })
              }
              onSelectAll={(ids) => setSelectedIds(new Set(ids))}
              onClearSelection={() => setSelectedIds(new Set())}
              onTriggerAction={handleTriggerAction}
            />
          </div>
        )}

        {activeView === 'undo' && (
          <UndoLogPanel
            batches={undoBatches}
            vaultFiles={vaultFiles}
            onUndoLast={() => handleUndoBatch()}
            onUndoBatch={(id) => handleUndoBatch(id)}
          />
        )}

        {activeView === 'settings' && (
          <SettingsPanel
            duplicateStrategy={duplicateStrategy}
            onChangeStrategy={(s) => {
              setDuplicateStrategy(s);
              showNotice(`تم تبديل استراتيجية التكرار إلى: ${DUPLICATE_STRATEGY_META[s].label}`);
            }}
            darkMode={darkMode}
            onToggleDarkMode={() => setDarkMode((d) => !d)}
          />
        )}

        {activeView === 'android' && <AndroidWorkspacePanel />}
      </main>

      {/* Mobile Thumb-Zone Bottom Navigation (compact <= 15% viewport height) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-4 items-center">
        {[
          { id: 'workspace' as ActiveView, label: 'الملفات', icon: Filter },
          { id: 'undo' as ActiveView, label: 'التراجع', icon: History },
          { id: 'settings' as ActiveView, label: 'الإعدادات', icon: Settings },
          { id: 'android' as ActiveView, label: 'Kotlin', icon: Code2 },
        ].map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveView(item.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                active ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Mandatory Dry Run Preview Modal */}
      <DryRunModal
        report={pendingDryRun}
        onCancel={() => setPendingDryRun(null)}
        onConfirm={handleConfirmDryRun}
      />
    </div>
  );
}
