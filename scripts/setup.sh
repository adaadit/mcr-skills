#!/usr/bin/env bash
# Memasang alat di runner GitHub (ubuntu-latest). Dipanggil workflow mcr-task.yml dan perintah build mcr-build.yml.
#   bash scripts/setup.sh          -> ffmpeg, espeak-ng, huruf Noto, llama.cpp (AI), Whisper, yt-dlp, Piper
#   bash scripts/setup.sh gambar   -> ditambah PyTorch CPU dan diffusers untuk membuat gambar (juga untuk "latar")
# Semua berjalan di runner tanpa API. Program llama.cpp dan model disimpan di ~/.cache (cache Actions).
set -euo pipefail
cd "$(dirname "$0")/.."
if ! command -v ffmpeg >/dev/null || ! command -v espeak-ng >/dev/null || ! fc-list | grep -qi "Noto Sans"; then
  sudo apt-get update -qq
  sudo apt-get install -y -qq --no-install-recommends ffmpeg espeak-ng fonts-noto-core >/dev/null
fi
LLAMA_TAG="${LLAMA_TAG:-b13032}"
LB="$HOME/.cache/llama/bin"
if [ ! -x "$LB/llama-server" ] || [ "$(cat "$LB/.tag" 2>/dev/null)" != "$LLAMA_TAG" ]; then
  rm -rf "$LB" && mkdir -p "$LB"
  curl -sSfL "https://github.com/ggml-org/llama.cpp/releases/download/$LLAMA_TAG/llama-$LLAMA_TAG-bin-ubuntu-x64.tar.gz" | tar -xz -C "$LB" --strip-components=1
  echo "$LLAMA_TAG" > "$LB/.tag"
fi
LD_LIBRARY_PATH="$LB:${LD_LIBRARY_PATH:-}" "$LB/llama-server" --version 2>&1 | grep -m1 -i version || true
python3 -m pip install -q --upgrade pip
python3 -m pip install -q -r requirements.txt
# nama tugas dari argumen, atau dari input workflow_dispatch (workflow lama hanya meneruskan "gambar")
TASK="${1:-}"
if [ -z "$TASK" ] && [ -n "${GITHUB_EVENT_PATH:-}" ] && [ -f "$GITHUB_EVENT_PATH" ]; then TASK="$(jq -r '.inputs.task // ""' "$GITHUB_EVENT_PATH")"; fi
if [ "$TASK" = "gambar" ] || [ "$TASK" = "latar" ]; then
  python3 -m pip install -q -r requirements-gambar.txt
fi
ffmpeg -version | head -1
python3 -c "import faster_whisper, piper; print('Whisper dan Piper siap')"
