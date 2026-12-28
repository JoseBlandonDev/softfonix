cmake_minimum_required(VERSION 3.22.1)
project(granola_whisper_jni LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

# Compila el bridge JNI para whisper.cpp en ARM64 (Snapdragon 685 — Redmi Note 12).
# Cuando clones whisper.cpp dentro de app/src/main/cpp/whisper.cpp, descomenta las
# líneas indicadas abajo y define -DENABLE_REAL_WHISPER=1.

add_library(
    granola_whisper_jni
    SHARED
    whisper_jni_stub.cpp
)

# === Para activar whisper.cpp real (ver SETUP_ANDROID.md) ===
# add_subdirectory(whisper.cpp)
# target_compile_definitions(granola_whisper_jni PRIVATE ENABLE_REAL_WHISPER=1)
# target_include_directories(granola_whisper_jni PRIVATE ${CMAKE_CURRENT_SOURCE_DIR}/whisper.cpp/include)
# target_link_libraries(granola_whisper_jni whisper log android)

find_library(log-lib log)
target_link_libraries(
    granola_whisper_jni
    ${log-lib}
)
