# SmartFM — مدير ملفات خفيف (Kotlin + Jetpack Compose)

## التشغيل المحلي على هاتف أندرويد
1. افتح مجلد `android/` في **Android Studio** (Ladybug أو أحدث).
2. تأكد من توفر **JDK 17** ومزامنة Gradle (`Sync Project with Gradle Files`).
3. صِل هاتفك بوضع USB Debugging أو استخدم المحاكي واضغط **Run**.
4. عند التشغيل الأول اضغط **اختر مجلداً** لمنح صلاحية **SAF (`OpenDocumentTree`)** على المجلد المطلوب (مثل الذاكرة المشتركة أو `Downloads`).

## الصلاحيات ومجلد الخزينة المخفي
- يعمل التطبيق افتراضياً بصلاحية **Storage Access Framework (SAF)** الآمنة دون الحاجة لصلاحيات واسعة.
- تلزم صلاحية `MANAGE_EXTERNAL_STORAGE` (المتوفرة اختيارياً في الإعدادات) **فقط** عند الرغبة في مسح شجرة النظام كاملة دفعة واحدة دون منتقي النظام، أو الوصول لمسارات محمية عبر `java.io.File`.
- تُحفظ السلة الداخلية (`.trash`)، العزل (`.quarantine`)، سجل التراجع (`undo_log.json`)، والقوالب (`presets.json`) داخل `.smartfm_vault/` في الجذر المختار بـ SAF.
