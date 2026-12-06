// Bedah konten referensi (Kreatif Lab > Bedah Konten): menonton video lengkap dengan suaranya, semuanya di runner GitHub.
//   gambar : 8 potongan merata (ffmpeg)            suara : transkrip Whisper + kenyaringan, jeda, kecepatan bicara (ffmpeg)
//   AI     : model terbuka di runner (llama.cpp + Qwen2.5-VL) membaca potongan gambar + transkrip + statistik suara lalu mengisi kolom bedah
// payload {media:{url}|{link}, prompt}  prompt = instruksi bedah dari MCR (bentuk JSON yang diminta MCR)
// hasil {out, mode, src, model, suara}
import fs from "node:fs";
import { ask, jsonOf } from "../lib/ai.mjs";
import { audioStats, audioWav, fmtT, frames, getMedia, probe, transcribe } from "../lib/media.mjs";
import { log } from "../lib/mcr.mjs";

export default async function bedah(p) {
  const file = await getMedia(p.media, "video");
  const info = await probe(file);
  log(`Media: ${info.dur.toFixed(1)} dtk, ${info.w}x${info.h}, suara ${info.audio ? "ada" : "tidak ada"}`);
  const still = !info.video || info.dur < 0.5;
  const shots = await frames(file, still ? 0 : info.dur, still ? 1 : 6, still ? 768 : 384);

  let tr = null, st = null;
  if (info.audio && !still) {
    const wav = await audioWav(file);
    st = await audioStats(wav, info.dur).catch(() => null);
    tr = await transcribe(wav).catch((e) => { log("Transkrip gagal:", e.message); return null; });
  }

  const data = [
    still ? "Konten ini GAMBAR statis." : `Durasi video: ${info.dur.toFixed(1)} detik, ${info.w}x${info.h}.`,
    tr && tr.segmen.length ? `TRANSKRIP UCAPAN (Whisper, bahasa ${tr.bahasa}, ${tr.kecepatan} kata per menit):\n${tr.segmen.map((s) => `[${fmtT(s.a)}-${fmtT(s.b)}] ${s.t}`).join("\n")}`
      : info.audio && !still ? "Ada suara tetapi tidak ada ucapan yang terbaca (kemungkinan hanya musik atau efek)." : still ? "" : "Video tanpa suara.",
    st ? `SUARA: kenyaringan ${st.lufs ?? "?"} LUFS, rentang dinamis ${st.lra ?? "?"} LU, hening total ${st.hening} dtk (${Math.round((st.rasioHening || 0) * 100)}% durasi). Hening sedikit dan rentang dinamis rendah biasanya berarti ada musik latar sepanjang video.` : "",
    !still && shots.length ? `Potongan gambar terlampir berurutan pada detik: ${shots.map((s) => s.t).join(", ")}. Pakai urutan ini untuk "adegan".` : "",
  ].filter(Boolean).join("\n\n");

  const text = `${p.prompt}\n\nDATA YANG DIBACA DARI KONTEN INI (gambar terlampir; ucapan dari transkrip). Kamu TIDAK mendengar suaranya langsung, jadi pakai transkrip dan data suara di bawah sebagai pengganti suara:\n${data}\n\nIsi "transkrip" dengan ucapan apa adanya dari transkrip di atas. Balas HANYA satu objek JSON.`;
  const r = await ask({ text, images: shots, json: true });
  const out = jsonOf(r.text);
  if (tr && tr.teks) out.transkrip = tr.teks;
  // model kecil kadang menulis "tidak ada risiko ..." sebagai risiko: buang
  if (Array.isArray(out.risiko)) out.risiko = out.risiko.filter((x) => !/^(konten ini |video ini |iklan ini )?(tidak|belum) /i.test(String(x).trim()));
  if (!still && !(Number(out.durasi) > 0)) out.durasi = Math.round(info.dur);
  fs.rmSync(file, { force: true });
  return {
    out, mode: still ? "gambar" : "video", model: r.model,
    src: still ? "gambar (repo GitHub)" : `video dengan suara (repo GitHub: ${shots.length} potongan gambar + transkrip Whisper)`,
    suara: tr || st ? { bahasa: tr?.bahasa || "", kecepatan: tr?.kecepatan || 0, ...(st || {}) } : null,
  };
}
