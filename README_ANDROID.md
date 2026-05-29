# تطبيق "الآن" (Alaan) - الدليل الشامل والنهائي لبناء تطبيق أندرويد (APK) 📟

هذا الملف هو المرجع التقني الوحيد الذي تحتاجه. يحتوي على خطوات البناء، إعدادات Firebase، وحلول المشكلات التقنية المستعصية.

---

## ⚠️ المتطلبات الأساسية (Prerequisites)
قبل البدء، تأكد من تثبيت البرامج التالية:
1. **[Node.js](https://nodejs.org/)**: الإصدار الموصى به (LTS).
2. **[Android Studio](https://developer.android.com/studio)**: لتوفير Android SDK.
3. **[Java JDK 17](https://www.oracle.com/java/technologies/javase/jdk17-archive-downloads.html)**: مطلوب لعملية البناء.

---

## 🚀 المرحلة الأولى: تثبيت التبعات وبناء الويب
افتح **Windows PowerShell كمسؤول** ونفذ الأوامر التالية في مجلد المشروع:

```powershell
# 1. تثبيت كافة المكتبات مع تجاهل أخطاء التعارض (أمر حاسم)
npm install --legacy-peer-deps

# 2. تثبيت إضافات Capacitor المتوافقة مع الإصدار 6
npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/filesystem@^6.0.0 @capacitor/local-notifications@^6.0.0 @capacitor/app@^6.0.0 @capacitor/assets@^3.0.5 @capacitor-community/privacy-screen@^6.0.0 @capacitor/haptics@^6.0.0 @capacitor/keyboard@^6.0.0 @capacitor/status-bar@^6.0.0 --legacy-peer-deps

# 3. بناء واجهة الويب وتحويلها إلى ملفات جاهزة
npm run build

# 4. إضافة منصة الأندرويد (إذا لم تكن موجودة)
npx cap add android
```

---

## 🔑 المرحلة الثانية: إعداد Firebase (هام جداً للنداء)
لكي يعمل نظام الإشعارات والنداء بشكل صحيح:
1. اذهب إلى **Firebase Console** (مشروع Poster/Alaan).
2. أضف تطبيق أندرويد باسم الحزمة: `com.alaan.app`.
3. حمل ملف `google-services.json`.
4. **المسار الصحيح:** ضعه في `android\app\google-services.json`.

---

## 🛠️ المرحلة الثالثة: ضبط الأذونات (AndroidManifest.xml)
افتح ملف `android\app\src\main\AndroidManifest.xml` وتأكد من وجود الأذونات التالية داخل وسم `<manifest>`:

```xml
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.CAMERA" />
<uses-permission android:name="android.permission.RECORD_AUDIO" />
<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
<uses-permission android:name="android.permission.VIBRATE" />
<uses-permission android:name="android.permission.POST_NOTIFICATIONS"/>
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.WAKE_LOCK" />
```
*(تأكد من إضافة `android:usesCleartextTraffic="true"` داخل وسم `<application>`)*.

---

## 📦 المرحلة الرابعة: استخراج التطبيق (APK)
نفذ الأوامر التالية للبناء المباشر:

```powershell
# 1. مزامنة الملفات مع مجلد الأندرويد
npx cap sync android

# 2. الدخول لمجلد أندرويد والبناء
cd android
.\gradlew clean
.\gradlew assembleDebug
```
**أين تجد التطبيق؟** في المسار: `android\app\build\outputs\apk\debug\app-debug.apk`.

---

## 🔄 كيفية التحديث (عند تعديل الكود)
إذا قمت بتعديل أي شيء في ملفات React/TypeScript:
1. `node generate-audio.js` (إذا عدلت نصوص التنبيهات).
2. `npm run build`
3. `npx cap sync android`
4. `cd android; .\gradlew assembleDebug`

---

## 🛠️ حل المشكلات الشائعة (Troubleshooting)

### 1. حل مشكلة تعارض المكتبات (Peer Dependencies)
إذا ظهرت أخطاء حمراء عند التثبيت، استخدم دائماً:
`npm install --legacy-peer-deps`

### 2. تنظيف المكتبات التالفة (الجذري)
إذا تداخلت المكتبات وفشل البناء، نفذ هذا الأمر لمسحها وإعادة تحميلها نظيفة:
```powershell
Remove-Item -Recurse -Force node_modules
Remove-Item -Force package-lock.json
npm install --legacy-peer-deps
```

### 3. رفع دوال فايربيز (Firebase Cloud Functions)
عند تعديل كود الإشعارات في الخلفية (ملف `functions/index.js`):
```powershell
cd functions
firebase use gen-lang-client-0802635279
firebase deploy --only functions
```

### 4. حل أخطاء Gradle
إذا فشل البناء داخل مجلد `android`:
`.\gradlew clean` ثم حاول البناء مجدداً.

### 5. الشاشة البيضاء
تأكد من تشغيل `npm run build` ثم `npx cap sync` قبل استخراج الـ APK.
