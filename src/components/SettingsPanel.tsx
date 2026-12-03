import React from 'react';
import { DUPLICATE_STRATEGY_META, DuplicateStrategy } from '../types/smartfm';
import { ShieldCheck, SlidersHorizontal } from 'lucide-react';

interface SettingsPanelProps {
  duplicateStrategy: DuplicateStrategy;
  onChangeStrategy: (strategy: DuplicateStrategy) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

const STRATEGIES: DuplicateStrategy[] = [
  'PARTIAL_THEN_FULL_SHA256',
  'FULL_SHA256',
  'FAST_MD5',
  'SIZE_ONLY',
];

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  duplicateStrategy,
  onChangeStrategy,
  darkMode,
  onToggleDarkMode,
}) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Duplicate Strategy (DataStore parity) */}
      <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                استراتيجية كشف الملفات المكررة (Duplicate Detection Strategy)
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              في تطبيق أندرويد يُحفظ هذا الخيار عبر <span className="font-mono">Preferences DataStore</span> ويرتبط مباشرة بمحرك الفلترة بحيث يُعاد تقييم التكرار فور التبديل.
            </p>
          </div>

          <button
            type="button"
            onClick={onToggleDarkMode}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            {darkMode ? 'الوضع الفاتح' : 'الوضع الداكن'}
          </button>
        </div>

        <div className="space-y-2.5">
          {STRATEGIES.map((strategy) => {
            const meta = DUPLICATE_STRATEGY_META[strategy];
            const active = duplicateStrategy === strategy;
            return (
              <label
                key={strategy}
                className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                  active
                    ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/30 dark:border-blue-500'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <input
                  type="radio"
                  name="duplicate-strategy"
                  checked={active}
                  onChange={() => onChangeStrategy(strategy)}
                  className="mt-1 text-blue-600"
                />
                <div className="space-y-1 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {meta.label}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {meta.badge}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {meta.description}
                  </p>
                </div>
              </label>
            );
          })}
        </div>
      </div>

      {/* Android Permissions Architecture */}
      <div className="lg:col-span-5 space-y-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              نموذج الصلاحيات: SAF مقابل MANAGE_EXTERNAL_STORAGE
            </h3>
          </div>
          <div className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            <p>
              <strong className="text-slate-900 dark:text-slate-100">1. الوضع الافتراضي (SAF — Storage Access Framework):</strong>{' '}
              يمنح المستخدم وصولاً دائماً عبر <span className="font-mono">OpenDocumentTree</span> لمجلدات مثل <span className="font-mono">Downloads</span> أو الذاكرة المشتركة دون طلب صلاحيات حساسة، وتُنشأ الخزينة المخفية <span className="font-mono">.smartfm_vault</span> داخله.
            </p>
            <p>
              <strong className="text-slate-900 dark:text-slate-100">2. متى يلزم MANAGE_EXTERNAL_STORAGE؟</strong>{' '}
              فقط عند الحاجة إلى فحص شجرة التخزين كاملةً دفعة واحدة خارج منتقي النظام، أو التعامل المباشر عبر <span className="font-mono">java.io.File</span> مع مسارات لا تغطيها أذونات SAF القياسية، وهو مرفوض في متجر Google Play ما لم يكن التطبيق مصنّفاً كأداة إدارة ملفات شاملة.
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            مزايا التنفيذ من الأسرع للأبطأ
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            يعالج المحرك شروط <span className="font-mono">Metadata</span> (الحجم، التواريخ، الامتداد/الفئة، الاسم) أولاً في الذاكرة دون أي قراءة من القرص، ثم يجمّع النتائج المتبقية حسب الحجم المتطابق قبل حساب أي <span className="font-mono">Hash</span>.
          </p>
        </div>
      </div>
    </div>
  );
};
