// Build video bersuara dari proyek AI Studio (dijalankan workflow mcr-build.yml dari MCR: AI Studio > Hasil > Build video di repo).
// Membaca data proyek dari $MCR_PAYLOAD dan menulis MP4 ke $MCR_OUTPUT. Semuanya di runner GitHub, tanpa kunci API:
//   gambar per scene : klip scene (bila ada), atau frame/foto scene dengan gerak kamera pelan (zoom)
//   suara per scene  : suara AI dari MCR bila masih cocok dengan teks, selain itu Piper (bahasa Indonesia) di runner
//   teks             : subtitle dari ucapan (bila proyek memintanya) dan teks layar
//   musik            : musik proyek dengan volume proyek, diturunkan otomatis saat ada ucapan
import fs from "node:fs";
import path from "node:path";
import { download, probe, sh } from "../lib/media.mjs";
import { tts } from "../lib/tts.mjs";
import { log } from "../lib/mcr.mjs";

const P = JSON.parse(fs.readFileSync(process.env.MCR_PAYLOAD || ".mcr/payload.json", "utf8"));
const OUT = process.env.MCR_OUTPUT || ".mcr/output.mp4";
const DIR = path.resolve(".mcr/build");
fs.mkdirSync(DIR, { recursive: true });
const W = P.output?.width || 720, H = P.output?.height || 1280, FPS = 30;
const FONT = "Noto Sans";

const assT = (s) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = (s % 60).toFixed(2).padStart(5, "0"); return `${h}:${String(m).padStart(2, "0")}:${x}`; };
const assEsc = (t) => String(t || "").replace(/[{}]/g, "").replace(/\\/g, "").replace(/\n/g, "\\N");
const fs_ = Math.round(H / 26); // ukuran huruf subtitle mengikuti tinggi video

// subtitle: ucapan dipecah per ~6 kata, waktunya dibagi sebanding jumlah huruf
function subsFor(text, dur) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const chunks = [];
  for (let i = 0; i < words.length; i += 6) chunks.push(words.slice(i, i + 6).join(" "));
  const total = chunks.reduce((a, c) => a + c.length, 0);
  let t = 0.1;
  return chunks.map((c) => { const d = ((dur - 0.2) * c.length) / total; const o = { a: t, b: t + d, t: c }; t += d; return o; });
}
function assFile(file, subs, layar, dur) {
  const head = `[Script Info]\nScriptType: v4.00+\nPlayResX: ${W}\nPlayResY: ${H}\nWrapStyle: 0\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n` +
    `Style: Sub,${FONT},${fs_},&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,1,0,0,0,100,100,0,0,1,${Math.max(2, Math.round(fs_ / 12))},0,2,${Math.round(W * 0.08)},${Math.round(W * 0.08)},${Math.round(H * 0.16)},1\n` +
    `Style: Layar,${FONT},${Math.round(fs_ * 1.15)},&H00FFFFFF,&H00FFFFFF,&H00000000,&HA0000000,1,0,0,0,100,100,0,0,3,${Math.round(fs_ / 4)},0,8,${Math.round(W * 0.08)},${Math.round(W * 0.08)},${Math.round(H * 0.1)},1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n`;
  const ev = [
    ...layar.filter(Boolean).slice(0, 1).map((t) => `Dialogue: 1,${assT(0)},${assT(dur)},Layar,,0,0,0,,${assEsc(t)}`),
    ...subs.map((s) => `Dialogue: 0,${assT(s.a)},${assT(s.b)},Sub,,0,0,0,,${assEsc(s.t)}`),
  ];
  fs.writeFileSync(file, head + ev.join("\n") + "\n");
}
const fEsc = (p) => p.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");

async function scene(s, i) {
  const tag = `s${String(i + 1).padStart(2, "0")}`;
  log(`Scene ${i + 1}: ${s.judul || s.text.slice(0, 40)}`);
  // suara
  let voice = null, vdur = 0;
  if (s.voice?.url && s.voice.fresh !== false) {
    try { voice = (await download(s.voice.url, path.join(DIR, `${tag}-suara-mcr`))).file; } catch (e) { log("Suara MCR tidak bisa diunduh:", e.message); }
  }
  if (!voice && s.text) voice = (await tts(s.text, path.join(DIR, `${tag}-suara.wav`), { speed: 0.95 })).file;
  if (voice) vdur = (await probe(voice)).dur;
  const dur = Math.max(1.5, Number(s.dur) || 0, vdur ? vdur + 0.35 : 0);
  // gambar
  const vsrc = s.clip || null, isrc = s.frame || s.image || null;
  let input = [], vf;
  if (vsrc) {
    const f = (await download(vsrc, path.join(DIR, `${tag}-klip.mp4`))).file;
    input = ["-stream_loop", "-1", "-i", f];
    vf = `[0:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},fps=${FPS},setsar=1`;
  } else if (isrc) {
    const f = (await download(isrc, path.join(DIR, `${tag}-gambar`))).file;
    const n = Math.ceil(dur * FPS), zin = i % 2 === 0;
    input = ["-i", f];
    vf = `[0:v]scale=${W * 2}:${H * 2}:force_original_aspect_ratio=increase,crop=${W * 2}:${H * 2},zoompan=z='${zin ? `1+0.10*on/${n}` : `1.10-0.10*on/${n}`}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${n}:s=${W}x${H}:fps=${FPS},setsar=1`;
  } else {
    input = ["-f", "lavfi", "-i", `color=c=0x111111:s=${W}x${H}:r=${FPS}`];
    vf = `[0:v]setsar=1`;
  }
  const subs = P.project?.subtitles !== false ? subsFor(s.text, vdur || dur) : [];
  const layar = (s.lines || []).map((l) => l.layar).filter(Boolean);
  if (subs.length || layar.length) { const a = path.join(DIR, `${tag}.ass`); assFile(a, subs, layar, dur); vf += `,subtitles='${fEsc(a)}'`; }
  vf += "[v]";
  const ain = voice ? ["-i", voice] : ["-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo"];
  const af = `[1:a]aresample=44100,aformat=channel_layouts=stereo,apad,atrim=0:${dur.toFixed(2)}[a]`;
  const out = path.join(DIR, `${tag}.mp4`);
  await sh("ffmpeg", ["-y", ...input, ...ain, "-filter_complex", `${vf};${af}`, "-map", "[v]", "-map", "[a]", "-t", dur.toFixed(2), "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", "-r", String(FPS), "-c:a", "aac", "-b:a", "160k", out]);
  return { out, dur };
}

const scenes = (P.scenes || []).filter((s) => s.text || s.clip || s.frame || s.image);
if (!scenes.length) throw new Error("Proyek belum punya scene yang bisa dibuat videonya.");
log(`Proyek ${P.project?.code || ""} ${P.project?.title || ""}: ${scenes.length} scene, ${W}x${H}`);
const parts = [];
for (const [i, s] of scenes.entries()) parts.push(await scene(s, i));
const list = path.join(DIR, "daftar.txt");
fs.writeFileSync(list, parts.map((p) => `file '${p.out.replace(/'/g, "'\\''")}'`).join("\n"));
const joined = path.join(DIR, "gabung.mp4");
await sh("ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", joined]);
const total = parts.reduce((a, p) => a + p.dur, 0);

fs.mkdirSync(path.dirname(path.resolve(OUT)), { recursive: true });
if (P.music?.url) {
  log("Menambahkan musik");
  const m = (await download(P.music.url, path.join(DIR, "musik"))).file;
  const vol = Math.max(0, Math.min(1, Number(P.music.volume ?? 0.2)));
  // musik diulang sepanjang video, diturunkan saat ada ucapan (sidechain), memudar di 1,5 detik terakhir
  await sh("ffmpeg", ["-y", "-i", joined, "-stream_loop", "-1", "-i", m, "-filter_complex",
    `[1:a]aresample=44100,aformat=channel_layouts=stereo,volume=${vol},atrim=0:${total.toFixed(2)},afade=t=out:st=${Math.max(0, total - 1.5).toFixed(2)}:d=1.5[m];[0:a]asplit=2[v1][v2];[m][v2]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=400[md];[v1][md]amix=inputs=2:duration=first:normalize=0[a]`,
    "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", OUT]);
} else {
  await sh("ffmpeg", ["-y", "-i", joined, "-c", "copy", "-movflags", "+faststart", OUT]);
}
const mb = fs.statSync(OUT).size / 1048576;
log(`Selesai: ${OUT} (${total.toFixed(1)} dtk, ${mb.toFixed(1)} MB)`);
if (mb > 100) throw new Error("Video lebih dari 100 MB.");
