#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
WHISPER_DIR="$APP_DIR/app/src/main/cpp/whisper.cpp"
MODELS_DIR="$APP_DIR/app/src/main/assets/models"
SILERO_PATH="$MODELS_DIR/silero_vad.onnx"

mkdir -p "$MODELS_DIR"

if [ ! -f "$WHISPER_DIR/CMakeLists.txt" ]; then
  echo ">>> Clonando whisper.cpp (--depth 1) en $WHISPER_DIR ..."
  rm -rf "$WHISPER_DIR"
  git clone --depth 1 https://github.com/ggml-org/whisper.cpp.git "$WHISPER_DIR"
else
  echo ">>> whisper.cpp ya está presente en $WHISPER_DIR"
fi

if [ ! -s "$SILERO_PATH" ]; then
  echo ">>> Descargando silero_vad.onnx en $SILERO_PATH ..."
  curl -fsSL -L -o "$SILERO_PATH" \
    "https://github.com/snakers4/silero-vad/raw/master/src/silero_vad/data/silero_vad.onnx"
else
  echo ">>> silero_vad.onnx ya está presente en $SILERO_PATH"
fi

ls -lh "$SILERO_PATH"
echo ">>> Dependencias nativas listas."
