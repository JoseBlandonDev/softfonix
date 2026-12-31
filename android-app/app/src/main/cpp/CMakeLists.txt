cmake_minimum_required(VERSION 3.22.1)
project(granola_whisper_jni LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_POSITION_INDEPENDENT_CODE ON)

add_library(
    granola_whisper_jni
    SHARED
    whisper_jni_stub.cpp
)

find_library(log-lib log)

if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/whisper.cpp/CMakeLists.txt")
    message(STATUS "Softfonix: Compilando whisper.cpp REAL para Redmi Note 14 ARMv8.2-A (FP16+DotProd)")
    set(SOFTFONIX_OPT_FLAGS "-O3 -DNDEBUG -march=armv8.2-a+fp16+dotprod")
    set(CMAKE_C_FLAGS "${CMAKE_C_FLAGS} ${SOFTFONIX_OPT_FLAGS}")
    set(CMAKE_CXX_FLAGS "${CMAKE_CXX_FLAGS} ${SOFTFONIX_OPT_FLAGS}")
    set(CMAKE_C_FLAGS_DEBUG "${SOFTFONIX_OPT_FLAGS}" CACHE STRING "" FORCE)
    set(CMAKE_CXX_FLAGS_DEBUG "${SOFTFONIX_OPT_FLAGS}" CACHE STRING "" FORCE)
    set(CMAKE_C_FLAGS_RELEASE "${SOFTFONIX_OPT_FLAGS}" CACHE STRING "" FORCE)
    set(CMAKE_CXX_FLAGS_RELEASE "${SOFTFONIX_OPT_FLAGS}" CACHE STRING "" FORCE)

    set(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)
    set(WHISPER_BUILD_TESTS OFF CACHE BOOL "" FORCE)
    set(WHISPER_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
    set(WHISPER_BUILD_SERVER OFF CACHE BOOL "" FORCE)
    set(GGML_OPENMP OFF CACHE BOOL "" FORCE)
    set(GGML_NATIVE OFF CACHE BOOL "" FORCE)
    set(GGML_CPU_ARM_ARCH "armv8.2-a+fp16+dotprod" CACHE STRING "" FORCE)
    set(GGML_LLAMAFILE OFF CACHE BOOL "" FORCE)
    set(GGML_VULKAN OFF CACHE BOOL "" FORCE)

    add_subdirectory(whisper.cpp "${CMAKE_BINARY_DIR}/whisper_build")

    target_compile_definitions(granola_whisper_jni PRIVATE ENABLE_REAL_WHISPER=1)
    target_include_directories(
        granola_whisper_jni
        PRIVATE
        "${CMAKE_CURRENT_SOURCE_DIR}/whisper.cpp/include"
        "${CMAKE_CURRENT_SOURCE_DIR}/whisper.cpp/ggml/include"
    )
    target_link_libraries(
        granola_whisper_jni
        PRIVATE
        whisper
        ${log-lib}
        android
    )
else()
    message(WARNING "Softfonix: whisper.cpp no encontrado; compilando stub seguro. Ejecuta scripts/fetch-native-deps.sh.")
    target_link_libraries(
        granola_whisper_jni
        PRIVATE
        ${log-lib}
    )
endif()
