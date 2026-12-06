"""Transkrip suara dengan faster-whisper (CPU). Pemakaian: python3 transcribe.py audio.wav [model]
audio.wav harus WAV 16 kHz mono 16-bit (dibuat ffmpeg di lib/media.mjs). Dibaca langsung dengan modul wave,
tanpa PyAV, supaya tidak terpengaruh perubahan versi PyAV.
Keluaran JSON: {"bahasa": "id", "teks": "...", "segmen": [{"a": 0.0, "b": 2.1, "t": "..."}]}"""
import json
import sys
import wave

import numpy as np
from faster_whisper import WhisperModel

path = sys.argv[1]
name = sys.argv[2] if len(sys.argv) > 2 else "small"
with wave.open(path, "rb") as w:
    if w.getframerate() != 16000 or w.getnchannels() != 1 or w.getsampwidth() != 2:
        raise SystemExit("WAV harus 16 kHz mono 16-bit")
    audio = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
model = WhisperModel(name, device="cpu", compute_type="int8")
segs, info = model.transcribe(audio, vad_filter=True, beam_size=5)
out = []
for s in segs:
    t = s.text.strip()
    if t:
        out.append({"a": round(s.start, 2), "b": round(s.end, 2), "t": t})
print(json.dumps({"bahasa": info.language, "teks": " ".join(x["t"] for x in out), "segmen": out}, ensure_ascii=False))
