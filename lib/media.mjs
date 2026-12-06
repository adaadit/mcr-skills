// Alat media: unduh, ffprobe, potongan gambar, suara, statistik suara, transkrip (faster-whisper).
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { WORK, log } from "./mcr.mjs";

export function sh(bin, args, { quiet = true, input } = {}) {
  return new Promise((ok, no) => {
    const p = spawn(bin, args, { stdio: ["pipe", "pipe", "pipe"] });
    let out = "", err = "";
    p.stdout.on("data", (d) => { out += d; });
    p.stderr.on("data", (d) => { err += d; if (!quiet) process.stderr.write(d); });
    p.on("error", no);
    p.on("close", (code) => code === 0 ? ok({ out, err }) : no(new Error(`${path.basename(bin)} gagal (${code}): ${err.slice(-600)}`)));
    if (input) p.stdin.end(input); else p.stdin.end();
  });
}

const MAX = 300 * 1048576;
export async function download(url, out) {
  const r = await fetch(url, { signal: AbortSignal.timeout(300000), headers: { "user-agent": "Mozilla/5.0 (mcr-skills)" } });
  if (!r.ok) throw new Error(`File tidak bisa diunduh (${r.status}).`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > MAX) throw new Error("File lebih dari 300 MB.");
  fs.writeFileSync(out, buf);
  return { file: out, type: (r.headers.get("content-type") || "").split(";")[0] };
}

// link TikTok, Instagram, YouTube, Facebook, dsb. lewat yt-dlp
export async function fetchLink(link, base) {
  await sh("yt-dlp", ["--no-playlist", "--no-warnings", "-f", "mp4/bestvideo*+bestaudio/best", "--merge-output-format", "mp4", "--max-filesize", "300M", "-o", base + ".%(ext)s", link], { quiet: true });
  const f = fs.readdirSync(path.dirname(base)).map((n) => path.join(path.dirname(base), n)).find((p) => p.startsWith(base + "."));
  if (!f) throw new Error("yt-dlp tidak menghasilkan file.");
  return f;
}

// ambil media dari payload MCR: {url} (link bertanda tangan atau CDN) atau {link} (halaman TikTok/IG/YouTube)
export async function getMedia(m, name = "media") {
  const base = path.join(WORK, name);
  if (m?.url) {
    const ext = (m.url.split("?")[0].match(/\.(mp4|mov|webm|m4a|mp3|wav|ogg|jpg|jpeg|png|webp)$/i) || [, "bin"])[1].toLowerCase();
    const { file } = await download(m.url, `${base}.${ext}`);
    return file;
  }
  if (m?.link) return await fetchLink(m.link, base);
  throw new Error("Payload tidak berisi media.");
}

export async function probe(file) {
  const { out } = await sh("ffprobe", ["-v", "error", "-show_entries", "format=duration:stream=codec_type,width,height", "-of", "json", file]);
  const j = JSON.parse(out), S = j.streams || [];
  const v = S.find((s) => s.codec_type === "video");
  return { dur: Number(j.format?.duration || 0), video: !!v, audio: S.some((s) => s.codec_type === "audio"), w: v?.width || 0, h: v?.height || 0 };
}

// n potongan gambar merata (JPEG, sisi terpanjang maks `box` px; kecil = AI di CPU lebih cepat) -> [{t, mime, b64, file}]
export async function frames(file, dur, n = 8, box = 384) {
  const dir = path.join(WORK, "frames");
  fs.mkdirSync(dir, { recursive: true });
  const out = [];
  const count = dur > 0 ? Math.max(1, Math.min(n, Math.ceil(dur))) : 1;
  for (let i = 0; i < count; i++) {
    const t = dur > 0 ? Math.min(dur - 0.05, (dur * (i + 0.5)) / count) : 0;
    const f = path.join(dir, `f${String(i).padStart(2, "0")}.jpg`);
    await sh("ffmpeg", ["-y", "-ss", t.toFixed(2), "-i", file, "-frames:v", "1", "-vf", `scale=w=${box}:h=${box}:force_original_aspect_ratio=decrease:force_divisible_by=2`, "-q:v", "4", f]).catch(() => null);
    if (fs.existsSync(f)) out.push({ t: Math.round(t * 10) / 10, mime: "image/jpeg", b64: fs.readFileSync(f).toString("base64"), file: f });
  }
  return out;
}

export async function audioWav(file) {
  const out = path.join(WORK, "audio.wav");
  await sh("ffmpeg", ["-y", "-i", file, "-vn", "-ac", "1", "-ar", "16000", out]);
  return out;
}

// statistik suara: kenyaringan, jeda hening, perkiraan musik (dari rasio hening dan rentang dinamis)
export async function audioStats(wav, dur) {
  const { err } = await sh("ffmpeg", ["-hide_banner", "-i", wav, "-af", "ebur128=peak=true,silencedetect=n=-35dB:d=0.4", "-f", "null", "-"]);
  const lufs = Number((err.match(/I:\s+(-?[\d.]+) LUFS/g) || []).pop()?.match(/-?[\d.]+/)?.[0] ?? NaN);
  const lra = Number((err.match(/LRA:\s+(-?[\d.]+) LU/g) || []).pop()?.match(/-?[\d.]+/)?.[0] ?? NaN);
  const sil = [...err.matchAll(/silence_duration: ([\d.]+)/g)].reduce((a, m) => a + Number(m[1]), 0);
  return { lufs: Number.isFinite(lufs) ? lufs : null, lra: Number.isFinite(lra) ? lra : null, hening: Math.round(sil * 10) / 10, rasioHening: dur ? Math.round((sil / dur) * 100) / 100 : null };
}

// transkrip faster-whisper -> {bahasa, teks, segmen:[{a,b,t}], kecepatan (kata per menit)}
export async function transcribe(wav) {
  const model = process.env.WHISPER_MODEL || "small";
  log(`Transkrip (faster-whisper ${model})`);
  const { out } = await sh("python3", [path.resolve("py/transcribe.py"), wav, model]);
  const j = JSON.parse(out.slice(out.indexOf("{")));
  const words = j.teks.split(/\s+/).filter(Boolean).length, talk = j.segmen.reduce((a, s) => a + (s.b - s.a), 0);
  return { ...j, kata: words, kecepatan: talk > 1 ? Math.round((words / talk) * 60) : 0 };
}

export const fmtT = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
