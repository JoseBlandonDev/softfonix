# Reglas ProGuard para JNI whisper.cpp y OkHttp
-keep class com.granolauni.recorder.whisper.WhisperCppNative { *; }
-dontwarn okhttp3.**
-dontwarn okio.**
