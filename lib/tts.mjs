// Suara ucapan bahasa Indonesia, dibuat di runner GitHub tanpa layanan luar:
//   Piper (model id_ID-news_tts-medium dari rhasspy/piper-voices, diunduh sekali lalu disimpan cache Actions)
//   cadangan espeak-ng bila Piper gagal (terdengar seperti robot).
// Lisensi data suara Piper Indonesia mengikuti datasetnya; periksa MODEL_CARD bila dipakai untuk iklan komersial.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { sh } from "./media.mjs";
import { log } from "./mcr.mjs";

const VOICE = process.env.PIPER_VOICE || "id_ID-news_tts-medium";
const DIR = path.join(os.homedir(), ".cache", "piper");
const HF = "https://huggingface.co/rhasspy/piper-voices/resolve/main";

async function voice() {
  const onnx = path.join(DIR, VOICE + ".onnx");
  if (fs.existsSync(onnx) && fs.existsSync(onnx + ".json")) return onnx;
  fs.mkdirSync(DIR, { recursive: true });
  const [lang, name, q] = VOICE.split("-"); // mis. id_ID / news_tts / medium
  const base = `${HF}/${lang.split("_")[0]}/${lang}/${name}/${q}/${VOICE}`;
  for (const ext of [".onnx", ".onnx.json"]) {
    log(`Mengunduh suara Piper ${VOICE}${ext}`);
    const r = await fetch(base + ext);
    if (!r.ok) throw new Error(`Suara Piper ${VOICE} tidak bisa diunduh (${r.status}).`);
    fs.writeFileSync(onnx.replace(/\.onnx$/, ext), Buffer.from(await r.arrayBuffer()));
  }
  return onnx;
}

// speed < 1 = lebih cepat (length_scale Piper)
export async function tts(text, out, opt = {}) {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  if (!t) throw new Error("Teks ucapan kosong.");
  try {
    const m = await voice();
    await sh("python3", ["-m", "piper", "-m", m, "-f", out, "--length-scale", String(opt.speed || 0.95), "--sentence-silence", "0.15"], { input: t });
    if (fs.existsSync(out) && fs.statSync(out).size > 1000) return { file: out, by: "piper" };
    throw new Error("file suara kosong");
  } catch (e) {
    log("Piper gagal, pakai espeak-ng:", e.message);
    await sh("espeak-ng", ["-v", "id", "-s", "165", "-w", out, t]);
    return { file: out, by: "espeak-ng" };
  }
}
