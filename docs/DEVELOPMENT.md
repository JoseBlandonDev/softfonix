# Desarrollo

## Web
Node 22. `npm install`, `npm run dev`, `npm run lint`, `npm run build`. Variables en `.env.example` (todas opcionales para desarrollo).

## Android
JDK 17, Android SDK 35 + build-tools 35.0.0, NDK 27.2.12479018, CMake 3.22.1.
```bash
./android-app/scripts/fetch-native-deps.sh   # whisper.cpp (ignorado por git) + silero_vad.onnx
./android-app/gradlew -p android-app assembleDebug --no-daemon
```
Instalar por USB: `scripts/install-usb-windows.ps1` o `scripts/install-usb-unix.sh` (descargan modelo y lo copian al teléfono).

## Verificar flags nativos
`rg "armv8.2-a" android-app/app/.cxx -g build.ninja`.

## Limitaciones
No hay tests automatizados de transcripción: se valida en el dispositivo. Un entorno remoto/VM no puede acceder al teléfono por USB.
