"""Transkrip suara dengan faster-whisper (CPU). Pemakaian: python3 transcribe.py audio.wav [model]
Keluaran JSON: {"bahasa": "id", "teks": "...", "segmen": [{"a": 0.0, "b": 2.1, "t": "..."}]}"""
import json
import sys

from faster_whisper import WhisperModel

wav = sys.argv[1]
name = sys.argv[2] if len(sys.argv) > 2 else "small"
model = WhisperModel(name, device="cpu", compute_type="int8")
segs, info = model.transcribe(wav, vad_filter=True, beam_size=5)
out = []
for s in segs:
    t = s.text.strip()
    if t:
        out.append({"a": round(s.start, 2), "b": round(s.end, 2), "t": t})
print(json.dumps({"bahasa": info.language, "teks": " ".join(x["t"] for x in out), "segmen": out}, ensure_ascii=False))
