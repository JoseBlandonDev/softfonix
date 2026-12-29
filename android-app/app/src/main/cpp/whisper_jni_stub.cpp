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
 * Bridge JNI real para whisper.cpp con `ggml-base-q5_1.bin`.
 * Configuración optimizada para Xiaomi Redmi Note 14 (Helio G99-Ultra / Dimensity 7025-Ultra · ARMv8.2-A FP16+DotProd):
 *   - use_gpu = false (CPU NEON + DotProd puro sin incompatibilidades Mali/IMG)
 *   - n_threads = 4
 *   - language = "es"
 *   - no_context = true (evita bucles de repetición entre bloques de 10–15 s)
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
    params.n_threads = nThreads > 0 ? nThreads : 2;
    params.greedy.best_of = 1;
    params.no_context = true;
    params.single_segment = false;
    params.no_speech_thold = 0.75f;

    // Ajustar audio_ctx a la duración real del bloque (evita procesar 30s completos en bloques de 6-10s)
    const int neededCtx = static_cast<int>((static_cast<double>(sampleCount) / 16000.0 / 30.0) * 1500.0) + 128;
    const int roundedCtx = ((neededCtx + 63) / 64) * 64;
    params.audio_ctx = roundedCtx < 256 ? 256 : (roundedCtx > 1500 ? 1500 : roundedCtx);

    params.initial_prompt =
        "Clase universitaria de Ingeniería de Sistemas en español: cálculo, álgebra lineal, matrices, programación, algoritmos, física, parcial, quiz, taller.";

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
