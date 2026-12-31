#include <jni.h>
#include <android/log.h>
#include <string>
#include <vector>
#include <unordered_set>
#include <algorithm>
#include <cctype>
#include <cstdint>

#define TAG "WhisperCppJNI"
#define LOGI(...) __android_log_print(ANDROID_LOG_INFO, TAG, __VA_ARGS__)
#define LOGE(...) __android_log_print(ANDROID_LOG_ERROR, TAG, __VA_ARGS__)

#ifdef ENABLE_REAL_WHISPER
#include "whisper.h"
#endif


#ifdef ENABLE_REAL_WHISPER
// ---------------------------------------------------------------------------
// Filtro "solo español": tokens que NUNCA deben salir en una clase en español.
//  - Palabras funcionales exclusivamente inglesas (the, and, you, thank...).
//  - Tokens con escrituras no latinas (cirílico, CJK, árabe, etc.).
// Se calcula una sola vez por contexto y se aplica en cada paso de decodificación.
// ---------------------------------------------------------------------------
static std::vector<int> g_suppressed_tokens;
static const char *kEnglishOnlyWords[] = {
    "the","and","you","your","yours","with","this","that","these","those","thank","thanks",
    "are","was","were","been","being","have","has","had","what","which","who","whom","they",
    "their","them","there","here","would","could","should","from","will","just","but","not",
    "it","its","is","of","to","in","on","at","by","or","if","an","be","do","does","did",
    "she","her","his","him","we","my","our","us","so","than","then","when","where","how",
    "why","yes","okay","ok","hello","hi","bye","please","subscribe","welcome","very","about",
    "because","into","over","also","some","any","all","can","get","got","going","know","like",
    "right","well","now","out","up","down","really","think","see","look","one","two"
};

static bool is_non_latin_codepoint(uint32_t cp) {
    if (cp < 0x0250) return false;                 // Latin básico + extendido
    if (cp >= 0x1E00 && cp <= 0x1EFF) return false; // Latin extendido adicional
    if (cp >= 0x2000 && cp <= 0x2BFF) return false; // puntuación, símbolos, flechas, matemáticas
    if (cp >= 0x20A0 && cp <= 0x20CF) return false;
    return true;                                    // cirílico, griego, árabe, CJK, hangul...
}

static bool token_has_non_latin(const std::string &t) {
    size_t i = 0;
    while (i < t.size()) {
        unsigned char c = static_cast<unsigned char>(t[i]);
        uint32_t cp = 0; int len = 1;
        if (c < 0x80) { cp = c; }
        else if ((c & 0xE0) == 0xC0) { len = 2; cp = c & 0x1F; }
        else if ((c & 0xF0) == 0xE0) { len = 3; cp = c & 0x0F; }
        else if ((c & 0xF8) == 0xF0) { len = 4; cp = c & 0x07; }
        else { i++; continue; }
        if (i + len > t.size()) break; // byte parcial: no se puede decidir
        for (int k = 1; k < len; ++k) cp = (cp << 6) | (static_cast<unsigned char>(t[i + k]) & 0x3F);
        if (is_non_latin_codepoint(cp)) return true;
        i += len;
    }
    return false;
}

static void build_spanish_only_filter(struct whisper_context *ctx) {
    g_suppressed_tokens.clear();
    std::unordered_set<std::string> english;
    for (const char *w : kEnglishOnlyWords) english.insert(w);
    const int eot = whisper_token_eot(ctx);
    for (int id = 0; id < eot; ++id) {
        const char *raw = whisper_token_to_str(ctx, id);
        if (raw == nullptr) continue;
        std::string t(raw);
        if (token_has_non_latin(t)) { g_suppressed_tokens.push_back(id); continue; }
        // Solo token completo con espacio inicial (palabra entera) o palabra aislada
        size_t b = 0, e = t.size();
        while (b < e && t[b] == ' ') b++;
        while (e > b && !std::isalpha(static_cast<unsigned char>(t[e - 1]))) e--;
        if (b == e) continue;
        std::string w = t.substr(b, e - b);
        bool ascii = std::all_of(w.begin(), w.end(), [](unsigned char c){ return std::isalpha(c) != 0; });
        if (!ascii) continue;
        std::transform(w.begin(), w.end(), w.begin(), [](unsigned char c){ return std::tolower(c); });
        // Solo suprimimos si el token empieza con espacio (palabra completa), para no romper
        // sub-palabras españolas como "to" dentro de "tomate".
        if (b > 0 && english.count(w)) g_suppressed_tokens.push_back(id);
    }
    LOGI("Filtro solo-español: %zu tokens suprimidos", g_suppressed_tokens.size());
}

static void spanish_only_logits_filter(struct whisper_context *, struct whisper_state *,
                                       const whisper_token_data *, int,
                                       float *logits, void *) {
    for (int id : g_suppressed_tokens) logits[id] = -INFINITY;
}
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
        build_spanish_only_filter(ctx);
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
    jint nThreads,
    jint beamSize,
    jstring promptJStr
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

    const char *promptC = promptJStr != nullptr ? env->GetStringUTFChars(promptJStr, nullptr) : nullptr;
    const std::string prompt = promptC != nullptr ? promptC : "";
    if (promptC != nullptr) env->ReleaseStringUTFChars(promptJStr, promptC);

    const bool useBeam = beamSize > 1;
    whisper_full_params params = whisper_full_default_params(
        useBeam ? WHISPER_SAMPLING_BEAM_SEARCH : WHISPER_SAMPLING_GREEDY);
    if (useBeam) params.beam_search.beam_size = beamSize;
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
    // Prompt neutro en español (sin datos falsos): ancla idioma, tildes y puntuación.
    params.initial_prompt = prompt.empty() ? nullptr : prompt.c_str();
    params.carry_initial_prompt = !prompt.empty();
    // Bloquea palabras exclusivamente inglesas y alfabetos no latinos.
    params.logits_filter_callback = spanish_only_logits_filter;
    params.logits_filter_callback_user_data = nullptr;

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
