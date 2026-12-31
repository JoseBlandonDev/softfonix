#include <jni.h>
#include <android/log.h>
#include <string>
#include <vector>

#define TAG "WhisperCppJNI"
#define LOGI(...) __android_log_print(ANDROID_LOG_INFO, TAG, __VA_ARGS__)
#define LOGE(...) __android_log_print(ANDROID_LOG_ERROR, TAG, __VA_ARGS__)

#ifdef ENABLE_REAL_WHISPER
#include "whisper.h"
#endif

/**
 * Bridge JNI real para whisper.cpp (ggml-base-q8_0.bin / ggml-small-q5_1.bin).
 * Configuración optimizada para Xiaomi Redmi Note 14 (ARMv8.2-A FP16+DotProd):
 *   - use_gpu = false (CPU NEON + DotProd puro)
 *   - n_threads = 4
 *   - audio_ctx = 0 (contexto completo entrenado de 1500 frames)
 *   - temperature_inc = 0.0f (sin re-decodificaciones lentas en bucle)
 *   - sin initial_prompt falso
 */
extern "C" {

JNIEXPORT jboolean JNICALL
Java_com_granolauni_recorder_whisper_WhisperCppNative_isRealWhisperCompiled(
    JNIEnv * /* env */,
    jobject /* thiz */
) {
#ifdef ENABLE_REAL_WHISPER
    return JNI_TRUE;
#else
    return JNI_FALSE;
#endif
}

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
    cparams.use_gpu = false;
    struct whisper_context *ctx = whisper_init_from_file_with_params(modelPath, cparams);
    if (ctx == nullptr) {
        LOGE("No se pudo inicializar whisper_context para %s", modelPath);
    } else {
        LOGI("whisper_context inicializado correctamente.");
    }
    env->ReleaseStringUTFChars(modelPathJStr, modelPath);
    return reinterpret_cast<jlong>(ctx);
#else
    env->ReleaseStringUTFChars(modelPathJStr, modelPath);
    LOGI("Modo stub activo (ENABLE_REAL_WHISPER no definido).");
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
    params.print_special = false;
    params.print_timestamps = false;
    params.translate = false;
    params.detect_language = false;
    params.language = language;
    params.n_threads = nThreads > 0 ? nThreads : 4;
    params.greedy.best_of = 1;
    params.no_context = true;
    params.no_timestamps = true;
    params.single_segment = true;
    params.suppress_blank = true;
    params.suppress_nst = true;
    params.audio_ctx = 0; // Preservar los 1500 frames de atención entrenados
    params.temperature = 0.0f;
    params.temperature_inc = 0.0f; // Evita hasta 6 re-decodificaciones lentas en audio ruidoso
    params.no_speech_thold = 0.6f;
    params.logprob_thold = -1.0f;
    params.entropy_thold = 2.4f;
    params.initial_prompt = nullptr;

    int rc = whisper_full(ctx, params, pcm.data(), sampleCount);
    std::string transcript;
    if (rc == 0) {
        const int nSegments = whisper_full_n_segments(ctx);
        for (int i = 0; i < nSegments; ++i) {
            const float noSpeechProb = whisper_full_get_segment_no_speech_prob(ctx, i);
            if (noSpeechProb > 0.72f) {
                continue;
            }
            const char *txt = whisper_full_get_segment_text(ctx, i);
            if (txt != nullptr) {
                if (!transcript.empty()) transcript += " ";
                transcript += txt;
            }
        }
    } else {
        LOGE("whisper_full falló con código %d", rc);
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
