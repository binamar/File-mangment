import React, { useState } from 'react';
import {
  CATEGORY_LABELS,
  DUPLICATE_STRATEGY_META,
  DuplicateStrategy,
  FIELD_LABELS,
  FilterEvaluationResult,
  FilterField,
  FilterOperator,
  FilterPreset,
  FilterQuery,
  FilterRule,
  LogicalCombinator,
  OPERATOR_LABELS,
  operatorsForField,
} from '../types/smartfm';
import { BookmarkPlus, Code2, Plus, RotateCcw, Trash2 } from 'lucide-react';

interface RuleBuilderPanelProps {
  query: FilterQuery;
  totalFilesCount: number;
  evaluation: FilterEvaluationResult;
  duplicateStrategy: DuplicateStrategy;
  presets: FilterPreset[];
  activePresetId: string | null;
  onCombinatorChange: (combinator: LogicalCombinator) => void;
  onAddRule: (rule: FilterRule) => void;
  onRemoveRule: (ruleId: string) => void;
  onClearRules: () => void;
  onApplyPreset: (preset: FilterPreset) => void;
  onSavePreset: (preset: FilterPreset) => void;
  onDeletePreset: (presetId: string) => void;
}

const ALL_FIELDS: FilterField[] = [
  'SIZE',
  'MODIFIED_DATE',
  'CREATED_DATE',
  'ACCESSED_DATE',
  'EXTENSION',
  'CATEGORY',
  'NAME',
  'PATH',
  'DUPLICATE',
];

function defaultValueFor(field: FilterField, operator: FilterOperator): string {
  if (field === 'SIZE') return '200MB';
  if (field === 'EXTENSION') return 'pdf, zip';
  if (field === 'CATEGORY') return 'DOCUMENTS';
  if (field === 'PATH') return 'Downloads';
  if (field === 'NAME') return '(1), copy';
  if (field === 'DUPLICATE') return '';
  if (operator === 'OLDER_THAN_DAYS') return '60';
  const today = new Date().toISOString().slice(0, 10);
  return today;
}

export const RuleBuilderPanel: React.FC<RuleBuilderPanelProps> = ({
  query,
  totalFilesCount,
  evaluation,
  duplicateStrategy,
  presets,
  activePresetId,
  onCombinatorChange,
  onAddRule,
  onRemoveRule,
  onClearRules,
  onApplyPreset,
  onSavePreset,
  onDeletePreset,
}) => {
  const [field, setField] = useState<FilterField>('SIZE');
  const [operator, setOperator] = useState<FilterOperator>('GREATER_THAN');
  const [value, setValue] = useState<string>('200MB');
  const [secondaryValue, setSecondaryValue] = useState<string>(new Date().toISOString().slice(0, 10));
  const [negate, setNegate] = useState<boolean>(false);

  const [showPresetForm, setShowPresetForm] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [presetDesc, setPresetDesc] = useState('');
  const [showPresetJson, setShowPresetJson] = useState(false);

  const availableOps = operatorsForField(field);

  const handleFieldChange = (nextField: FilterField) => {
    setField(nextField);
    const ops = operatorsForField(nextField);
    const nextOp = ops[0];
    setOperator(nextOp);
    setValue(defaultValueFor(nextField, nextOp));
    setNegate(false);
  };

  const handleOperatorChange = (nextOp: FilterOperator) => {
    setOperator(nextOp);
    if (nextOp === 'OLDER_THAN_DAYS' && !/^\d+$/.test(value.trim())) {
      setValue('60');
    } else if (
      (nextOp === 'BEFORE' || nextOp === 'AFTER' || nextOp === 'BETWEEN') &&
      !/^\d{4}-\d{2}-\d{2}$/.test(value.trim())
    ) {
      const d = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
      setValue(d);
    }
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    onAddRule({
      id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      field,
      operator,
      value: field === 'DUPLICATE' ? '' : value.trim(),
      secondaryValue: operator === 'BETWEEN' ? secondaryValue.trim() : undefined,
      negate,
    });
  };

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!presetName.trim() || query.rules.length === 0) return;
    onSavePreset({
      id: activePresetId && presets.some((p) => p.id === activePresetId) ? activePresetId : `preset-${Date.now()}`,
      name: presetName.trim(),
      description: presetDesc.trim() || `قالب مخصص (${query.rules.length} شروط)`,
      query,
    });
    setPresetName('');
    setPresetDesc('');
    setShowPresetForm(false);
  };

  return (
    <section className="space-y-4">
      {/* Presets Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              القوالب الجاهزة (JSON Presets)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              اختر قالباً لتطبيق قواعد مركبة فوراً أو عدّله واحفظ نسختك الخاصة.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPresetJson((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>{showPresetJson ? 'إخفاء JSON' : 'عرض JSON'}</span>
            </button>
            {query.rules.length > 0 && (
              <button
                type="button"
                onClick={() => setShowPresetForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>حفظ كقالب</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2.5">
          {presets.map((preset) => {
            const isActive = activePresetId === preset.id;
            const isDefault = ['heavy_old_non_docs', 'duplicate_downloads', 'period_collector', 'true_duplicates'].includes(
              preset.id
            );
            return (
              <div
                key={preset.id}
                className={`group relative rounded-lg border p-3 transition-colors ${
                  isActive
                    ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/30 dark:border-blue-500'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/50 dark:bg-slate-950/40'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onApplyPreset(preset)}
                  className="w-full text-right space-y-1 focus:outline-none"
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {preset.name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                    {preset.description}
                  </div>
                  <div className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums pt-1">
                    {preset.query.combinator} · {preset.query.rules.length} شروط
                  </div>
                </button>
                {!isDefault && (
                  <button
                    type="button"
                    onClick={() => onDeletePreset(preset.id)}
                    title="حذف القالب"
                    className="absolute top-2.5 left-2.5 p-1 text-slate-400 hover:text-red-600 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {showPresetForm && (
          <form onSubmit={handleSavePreset} className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-2">
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="اسم القالب (مثلاً: ملفات الفيديو المؤقتة)"
              className="flex-1 min-w-[200px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              required
            />
            <input
              type="text"
              value={presetDesc}
              onChange={(e) => setPresetDesc(e.target.value)}
              placeholder="وصف مختصر (اختياري)"
              className="flex-1 min-w-[200px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              تأكيد الحفظ
            </button>
          </form>
        )}

        {showPresetJson && (
          <pre
            dir="ltr"
            className="text-xs font-mono p-3 rounded-lg bg-slate-950 text-slate-200 overflow-x-auto max-h-56 border border-slate-800"
          >
            {JSON.stringify(presets, null, 2)}
          </pre>
        )}
      </div>

      {/* Rule Builder */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              منشئ القواعد المركب
            </h2>
            <div className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(['AND', 'OR'] as LogicalCombinator[]).map((comb) => (
                <button
                  key={comb}
                  type="button"
                  onClick={() => onCombinatorChange(comb)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    query.combinator === comb
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {comb === 'AND' ? 'و (AND)' : 'أو (OR)'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span>إجمالي: {totalFilesCount}</span>
            <span aria-hidden="true">·</span>
            <span>مرشح Metadata: {evaluation.metadataCandidateCount}</span>
            <span aria-hidden="true">·</span>
            <span>فحص Hash: {evaluation.hashedFilesCount}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{evaluation.elapsedMs}ms</span>
            {query.rules.length > 0 && (
              <button
                type="button"
                onClick={onClearRules}
                className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 mr-2 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>إعادة ضبط</span>
              </button>
            )}
          </div>
        </div>

        {/* Add Condition Form: Field -> Operator -> Value */}
        <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
          <div className="lg:col-span-3 space-y-1">
            <label className="block text-xs text-slate-600 dark:text-slate-400">1. الحقل</label>
            <select
              value={field}
              onChange={(e) => handleFieldChange(e.target.value as FilterField)}
              className="w-full h-10 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {ALL_FIELDS.map((f) => (
                <option key={f} value={f}>
                  {FIELD_LABELS[f]}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3 space-y-1">
            <label className="block text-xs text-slate-600 dark:text-slate-400">2. المعامل</label>
            <select
              value={operator}
              onChange={(e) => handleOperatorChange(e.target.value as FilterOperator)}
              className="w-full h-10 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {availableOps.map((op) => (
                <option key={op} value={op}>
                  {OPERATOR_LABELS[op]}
                </option>
              ))}
            </select>
          </div>

          <div className={operator === 'BETWEEN' ? 'lg:col-span-2 space-y-1' : 'lg:col-span-4 space-y-1'}>
            <label className="block text-xs text-slate-600 dark:text-slate-400">
              {field === 'DUPLICATE' ? '3. الاستراتيجية النشطة' : operator === 'BETWEEN' ? '3. من تاريخ' : '3. القيمة'}
            </label>
            {field === 'DUPLICATE' ? (
              <div className="h-10 px-3 flex items-center text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 truncate">
                {DUPLICATE_STRATEGY_META[duplicateStrategy].label}
              </div>
            ) : field === 'CATEGORY' ? (
              <select
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="w-full h-10 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label} ({k})
                  </option>
                ))}
              </select>
            ) : operator === 'BEFORE' || operator === 'AFTER' || operator === 'BETWEEN' ? (
              <input
                type="date"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="w-full h-10 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono"
              />
            ) : (
              <input
                type="text"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder={
                  field === 'SIZE'
                    ? '200MB أو 500KB أو 1GB'
                    : field === 'EXTENSION'
                      ? 'pdf, zip, mp4'
                      : field === 'NAME'
                        ? '(1), copy أو تعبير Regex'
                        : 'قيمة الشرط'
                }
                className="w-full h-10 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            )}
          </div>

          {operator === 'BETWEEN' && (
            <div className="lg:col-span-2 space-y-1">
              <label className="block text-xs text-slate-600 dark:text-slate-400">إلى تاريخ</label>
              <input
                type="date"
                value={secondaryValue}
                onChange={(e) => setSecondaryValue(e.target.value)}
                className="w-full h-10 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono"
              />
            </div>
          )}

          <div className="lg:col-span-2 flex items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap shrink-0">
              <input
                type="checkbox"
                checked={negate}
                onChange={(e) => setNegate(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              <span>عكس</span>
            </label>
            <button
              type="submit"
              className="flex-1 h-10 inline-flex items-center justify-center gap-1.5 px-4 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة</span>
            </button>
          </div>
        </form>

        {/* Active Rules List */}
        {query.rules.length > 0 ? (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
            {query.rules.map((rule, index) => (
              <div
                key={rule.id}
                className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2 text-slate-700 dark:text-slate-300">
                  {index > 0 && (
                    <span className="font-mono text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                      {query.combinator}
                    </span>
                  )}
                  {rule.negate && (
                    <span className="font-mono text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                      NOT
                    </span>
                  )}
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {FIELD_LABELS[rule.field]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{OPERATOR_LABELS[rule.operator]}</span>
                  {rule.field === 'DUPLICATE' ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-slate-500 dark:text-slate-400">
                        {DUPLICATE_STRATEGY_META[duplicateStrategy].badge}
                      </span>
                    </>
                  ) : (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-slate-900 dark:text-slate-100">
                        {rule.secondaryValue ? `${rule.value} → ${rule.secondaryValue}` : rule.value}
                      </span>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onRemoveRule(rule.id)}
                  className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors shrink-0"
                  aria-label="إزالة الشرط"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
            لا توجد شروط نشطة حالياً — تُعرض جميع الملفات. أضف شرطاً أو اختر قالباً جاهزاً أعلاه.
          </p>
        )}
      </div>
    </section>
  );
};
