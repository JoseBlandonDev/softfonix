plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "com.granolauni.recorder"
    compileSdk = 35
    ndkVersion = "27.2.12479018"

    defaultConfig {
        applicationId = "com.softfonix.recorder"
        minSdk = 26
        targetSdk = 35
        versionCode = 11
        versionName = "0.4.1"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"

        // Optimizado para Xiaomi Redmi Note 14 (Helio G99-Ultra / Dimensity 7025-Ultra · ARMv8.2-A)
        ndk {
            abiFilters += listOf("arm64-v8a")
        }

        externalNativeBuild {
            cmake {
                // Ambos SoCs del Redmi Note 14 (Cortex-A76/A78 + A55) soportan FP16 y DotProd (asimdhp/asimddp).
                cFlags += listOf("-O3", "-march=armv8.2-a+fp16+dotprod", "-DNDEBUG")
                cppFlags += listOf("-std=c++17", "-O3", "-march=armv8.2-a+fp16+dotprod", "-DNDEBUG")
                arguments += listOf(
                    "-DCMAKE_BUILD_TYPE=Release",
                    "-DANDROID_STL=c++_shared",
                    "-DGGML_OPENMP=OFF",
                    "-DGGML_NATIVE=OFF",
                    "-DGGML_CPU_ARM_ARCH=armv8.2-a+fp16+dotprod"
                )
            }
        }

        // Sobrescribir en la pantalla de configuración (o pegando el JSON desde /celular)
        buildConfigField("String", "DEFAULT_API_BASE_URL", "\"http://10.0.2.2:3000\"")
        buildConfigField("String", "DEFAULT_INGEST_API_KEY", "\"softfonix-uni-dev-key-2026\"")
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    externalNativeBuild {
        cmake {
            path = file("src/main/cpp/CMakeLists.txt")
            version = "3.22.1"
        }
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.11.00")
    implementation(composeBom)
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")

    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")

    // Coroutines para audio PCM, cola Whisper y sincronización HTTP
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")

    // Cliente HTTP OkHttp para /api/clases/ingest, /api/health, /api/materias y descarga del modelo Whisper
    implementation("com.squareup.okhttp3:okhttp:4.12.0")

    // ONNX Runtime Android para ejecutar Silero VAD (silero_vad.onnx) en tiempo real
    implementation("com.microsoft.onnxruntime:onnxruntime-android:1.19.2")

    debugImplementation("androidx.compose.ui:ui-tooling")
}
