#!/usr/bin/env bash
# Memasang alat di runner GitHub (ubuntu-latest). Dipanggil workflow mcr-task.yml dan perintah build mcr-build.yml.
#   bash scripts/setup.sh          -> ffmpeg, espeak-ng, huruf Noto, Copilot CLI, Whisper, yt-dlp, Piper
#   bash scripts/setup.sh gambar   -> ditambah PyTorch CPU dan diffusers untuk membuat gambar
set -euo pipefail
cd "$(dirname "$0")/.."
if ! command -v ffmpeg >/dev/null || ! command -v espeak-ng >/dev/null || ! fc-list | grep -qi "Noto Sans"; then
  sudo apt-get update -qq
  sudo apt-get install -y -qq --no-install-recommends ffmpeg espeak-ng fonts-noto-core >/dev/null
fi
command -v copilot >/dev/null || npm install -g -s @github/copilot
python3 -m pip install -q --upgrade pip
python3 -m pip install -q -r requirements.txt
if [ "${1:-}" = "gambar" ]; then
  python3 -m pip install -q -r requirements-gambar.txt
fi
ffmpeg -version | head -1
python3 -c "import faster_whisper, piper; print('Whisper dan Piper siap')"
