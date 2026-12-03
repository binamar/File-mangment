import settingsGradle from '../../android/settings.gradle.kts?raw';
import rootBuildGradle from '../../android/build.gradle.kts?raw';
import gradleProperties from '../../android/gradle.properties?raw';
import appBuildGradle from '../../android/app/build.gradle.kts?raw';
import manifestXml from '../../android/app/src/main/AndroidManifest.xml?raw';
import stringsXml from '../../android/app/src/main/res/values/strings.xml?raw';
import themesXml from '../../android/app/src/main/res/values/themes.xml?raw';
import proguardRules from '../../android/app/proguard-rules.pro?raw';
import readmeMd from '../../android/README.md?raw';
import fileModelsKt from '../../android/app/src/main/java/com/smartfm/app/model/FileModels.kt?raw';
import filterEngineKt from '../../android/app/src/main/java/com/smartfm/app/engine/SmartFilterEngine.kt?raw';
import settingsRepoKt from '../../android/app/src/main/java/com/smartfm/app/data/SettingsRepository.kt?raw';
import safVaultKt from '../../android/app/src/main/java/com/smartfm/app/ops/SafVaultManager.kt?raw';
import viewModelKt from '../../android/app/src/main/java/com/smartfm/app/ui/SmartFmViewModel.kt?raw';
import composeUiKt from '../../android/app/src/main/java/com/smartfm/app/ui/SmartFmApp.kt?raw';
import mainActivityKt from '../../android/app/src/main/java/com/smartfm/app/MainActivity.kt?raw';

export interface WorkspaceSourceFile {
  path: string;
  section: 'المحرك والنماذج' | 'العمليات والتخزين' | 'الواجهة والإعدادات' | 'Gradle والإعداد';
  summary: string;
  content: string;
}

export const ANDROID_WORKSPACE_FILES: WorkspaceSourceFile[] = [
  {
    path: 'android/app/src/main/java/com/smartfm/app/model/FileModels.kt',
    section: 'المحرك والنماذج',
    summary: 'نماذج البيانات: FilterRule، FilterQuery، DuplicateStrategy، DryRunReport، UndoBatch، FilterPreset.',
    content: fileModelsKt,
  },
  {
    path: 'android/app/src/main/java/com/smartfm/app/engine/SmartFilterEngine.kt',
    section: 'المحرك والنماذج',
    summary: 'دالة المحرك المستقلة evaluateFilterEngine: Metadata أولاً ثم Hash على المرشحين فقط.',
    content: filterEngineKt,
  },
  {
    path: 'android/app/src/main/java/com/smartfm/app/ops/SafVaultManager.kt',
    section: 'العمليات والتخزين',
    summary: 'إدارة SAF والمجلد المخفي (.smartfm_vault) ومنع الاستبدال وسجل التراجع JSON.',
    content: safVaultKt,
  },
  {
    path: 'android/app/src/main/java/com/smartfm/app/data/SettingsRepository.kt',
    section: 'العمليات والتخزين',
    summary: 'تخزين استراتيجية كشف التكرار ومسار SAF عبر Preferences DataStore.',
    content: settingsRepoKt,
  },
  {
    path: 'android/app/src/main/java/com/smartfm/app/ui/SmartFmViewModel.kt',
    section: 'الواجهة والإعدادات',
    summary: 'ربط DataStore بمحرك الفلاتر فوراً وإدارة Dry Run وعمليات التراجع.',
    content: viewModelKt,
  },
  {
    path: 'android/app/src/main/java/com/smartfm/app/ui/SmartFmApp.kt',
    section: 'الواجهة والإعدادات',
    summary: 'واجهة Jetpack Compose Material 3 الكاملة مع منشئ القواعد والمعاينة والإعدادات.',
    content: composeUiKt,
  },
  {
    path: 'android/app/src/main/java/com/smartfm/app/MainActivity.kt',
    section: 'الواجهة والإعدادات',
    summary: 'نقطة دخول التطبيق وتفعيل Edge-to-Edge.',
    content: mainActivityKt,
  },
  {
    path: 'android/app/build.gradle.kts',
    section: 'Gradle والإعداد',
    summary: 'إعدادات الحزمة والاعتماديات الخفيفة (Compose Material 3، DocumentFile، DataStore).',
    content: appBuildGradle,
  },
  {
    path: 'android/app/src/main/AndroidManifest.xml',
    section: 'Gradle والإعداد',
    summary: 'تصريح الصلاحيات (SAF افتراضياً وMANAGE_EXTERNAL_STORAGE اختيارياً).',
    content: manifestXml,
  },
  {
    path: 'android/build.gradle.kts',
    section: 'Gradle والإعداد',
    summary: 'إعداد إضافات Gradle وKotlin Compose.',
    content: rootBuildGradle,
  },
  {
    path: 'android/settings.gradle.kts',
    section: 'Gradle والإعداد',
    summary: 'تعريف اسم المشروع والمستودعات.',
    content: settingsGradle,
  },
  {
    path: 'android/gradle.properties',
    section: 'Gradle والإعداد',
    summary: 'خصائص JVM وAndroidX.',
    content: gradleProperties,
  },
  {
    path: 'android/app/src/main/res/values/strings.xml',
    section: 'Gradle والإعداد',
    summary: 'اسم التطبيق.',
    content: stringsXml,
  },
  {
    path: 'android/app/src/main/res/values/themes.xml',
    section: 'Gradle والإعداد',
    summary: 'سمة النافذة الأساسية.',
    content: themesXml,
  },
  {
    path: 'android/app/proguard-rules.pro',
    section: 'Gradle والإعداد',
    summary: 'قواعد ProGuard لحفظ نماذج البيانات عند التصغير.',
    content: proguardRules,
  },
  {
    path: 'android/README.md',
    section: 'Gradle والإعداد',
    summary: 'دليل التشغيل المحلي وملاحظات الصلاحيات.',
    content: readmeMd,
  },
];
