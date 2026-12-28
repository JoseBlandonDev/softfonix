#include <jni.h>
#include <android/log.h>
#include <string>
#include <vector>

#define TAG "WhisperCppJNI"
#define LOGI(...) __android_log_print(ANDROID_LOG_INFO, TAG, __VA_ARGS__)

#ifdef ENABLE_REAL_WHISPER
#include "whisper.h"
#endif

/**
 * Bridge JNI listo para conectar whisper.cpp con `ggml-base-q5_1.bin`.
 * Configuración objetivo para Xiaomi Redmi Note 12 (Snapdragon 685, 4 núcleos Cortex-A73):
 *   - n_threads = 4
 *   - language  = "es"
 *   - audio PCM float32 mono a 16 kHz en bloques VAD de 10–15 s.
 */
extern "C" {

JNIEXPORT jlong JNICALL
Java_com_granolauni_recorder_whisper_WhisperCppNative_initContext(
    JNIEnv *env,
    jobject /* thiz */,
    jstring modelPathJStr
) {
    const char *modelPath = env->GetStringUTFChars(modelPathJStr, nullptr);
    LOGI("Inicializando contexto Whisper desde: %s", modelPath);

#ifdef ENABLE_REAL_WHISPER
    struct whisper_context_params cparams = whisper_context_default_params();
    struct whisper_context *ctx = whisper_init_from_file_with_params(modelPath, cparams);
    env->ReleaseStringUTFChars(modelPathJStr, modelPath);
    return reinterpret_cast<jlong>(ctx);
#else
    env->ReleaseStringUTFChars(modelPathJStr, modelPath);
    LOGI("Modo stub activo (ENABLE_REAL_WHISPER no definido). Ver SETUP_ANDROID.md.");
    return 0L;
#endif
}

JNIEXPORT jstring JNICALL
Java_com_granolauni_recorder_whisper_WhisperCppNative_fullTranscribeChunk(
    JNIEnv *env,
    jobject /* thiz */,
    jlong contextPtr,
    jfloatArray audioSamples,
    jstring languageJStr,
    jint nThreads
) {
    const char *language = env->GetStringUTFChars(languageJStr, nullptr);
    jsize sampleCount = env->GetArrayLength(audioSamples);

#ifdef ENABLE_REAL_WHISPER
    auto *ctx = reinterpret_cast<struct whisper_context *>(contextPtr);
    if (ctx == nullptr || sampleCount <= 0) {
        env->ReleaseStringUTFChars(languageJStr, language);
        return env->NewStringUTF("");
    }

    std::vector<float> pcm(sampleCount);
    env->GetFloatArrayRegion(audioSamples, 0, sampleCount, pcm.data());

    whisper_full_params params = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
    params.print_realtime = false;
    params.print_progress = false;
    params.print_timestamps = false;
    params.translate = false;
    params.language = language;
    params.n_threads = nThreads > 0 ? nThreads : 4;
    params.no_context = false;
    params.single_segment = false;

    int rc = whisper_full(ctx, params, pcm.data(), sampleCount);
    std::string transcript;
    if (rc == 0) {
        const int nSegments = whisper_full_n_segments(ctx);
        for (int i = 0; i < nSegments; ++i) {
            const char *txt = whisper_full_get_segment_text(ctx, i);
            if (txt != nullptr) {
                if (!transcript.empty()) transcript += " ";
                transcript += txt;
            }
        }
    }

    env->ReleaseStringUTFChars(languageJStr, language);
    return env->NewStringUTF(transcript.c_str());
#else
    LOGI("Stub transcribe: samples=%d lang=%s threads=%d ctx=%lld",
         sampleCount, language, nThreads, static_cast<long long>(contextPtr));
    env->ReleaseStringUTFChars(languageJStr, language);
    return env->NewStringUTF("");
#endif
}

JNIEXPORT void JNICALL
Java_com_granolauni_recorder_whisper_WhisperCppNative_freeContext(
    JNIEnv * /* env */,
    jobject /* thiz */,
    jlong contextPtr
) {
#ifdef ENABLE_REAL_WHISPER
    auto *ctx = reinterpret_cast<struct whisper_context *>(contextPtr);
    if (ctx != nullptr) {
        whisper_free(ctx);
    }
#else
    (void)contextPtr;
#endif
}

} // extern "C"
