# Optimization and Obfuscation
# تقليل عدد مرات التحسين لتسريع التطبيق ومنع التعليق
-optimizationpasses 1
-allowaccessmodification
-dontpreverify
-dontusemixedcaseclassnames
-dontskipnonpubliclibraryclasses
-verbose

# --- Capacitor Core Protection ---
-keep class com.getcapacitor.** { *; }
-keep interface com.getcapacitor.** { *; }
-keep class * extends com.getcapacitor.Plugin { *; }
-keep class * extends com.getcapacitor.BridgeActivity { *; }

# Keep Capacitor Annotations and Methods (CRITICAL)
-keepattributes *Annotation*,SourceFile,LineNumberTable,Signature,InnerClasses,AnnotationDefault,EnclosingMethod
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.annotation.PluginMethod <methods>;
}

# --- Native App Protection (Alaan Specific) ---
-keep class com.alaan.app.** { *; }

# --- WebRTC (ضروري جداً للاتصال الأونلاين P2P) ---
# نضمن بقاء مكتبات الاتصال كما هي لمنع فشل الاتصال الأونلاين
-keep class org.webrtc.** { *; }
-dontwarn org.webrtc.**

# --- Firebase & Google Play Services ---
-keep class com.google.firebase.** { *; }
-keep class com.google.android.gms.** { *; }
-dontwarn com.google.firebase.**
-dontwarn com.google.android.gms.**

# --- Serialization & JSON Protection ---
-keepclassmembers class * implements java.io.Serializable {
    static final long serialVersionUID;
    private static final java.io.ObjectStreamField[] serialPersistentFields;
    private void writeObject(java.io.ObjectOutputStream);
    private void readObject(java.io.ObjectInputStream);
    java.lang.Object writeReplace();
    java.lang.Object readResolve();
}
-keep class com.google.gson.** { *; }
-keepclassmembers class * {
    @com.google.gson.annotations.SerializedName <fields>;
}

# --- General ---
-dontwarn com.getcapacitor.**
-dontwarn androidx.**
-dontnote **
-dontwarn okio.**
-dontwarn javax.annotation.**
-dontwarn org.checkerframework.**
