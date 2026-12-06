// Analisis suara dari video atau file audio: transkrip dengan waktu, statistik suara, dan penilaian AI.
// payload {media:{url}|{link}, question?}
// hasil {transkrip, bahasa, segmen, kecepatan, statistik, analisa:{nada, emosi, musik, kejelasan, hook_suara, saran[]}, model}
import { ask, jsonOf } from "../lib/ai.mjs";
import { audioStats, audioWav, fmtT, getMedia, probe, transcribe } from "../lib/media.mjs";

export default async function suara(p) {
  const file = await getMedia(p.media, "audio");
  const info = await probe(file);
  if (!info.audio) throw new Error("File ini tidak punya suara.");
  const wav = await audioWav(file);
  const [tr, st] = await Promise.all([transcribe(wav), audioStats(wav, info.dur)]);
  const r = await ask({
    json: true,
    text: `Kamu audio director iklan di Indonesia. Nilai suara konten ini dari data berikut.
Durasi ${info.dur.toFixed(1)} dtk. Kecepatan bicara ${tr.kecepatan} kata per menit. Kenyaringan ${st.lufs ?? "?"} LUFS, rentang dinamis ${st.lra ?? "?"} LU, hening ${st.hening} dtk.
TRANSKRIP:\n${tr.segmen.map((s) => `[${fmtT(s.a)}-${fmtT(s.b)}] ${s.t}`).join("\n") || "(tidak ada ucapan)"}
${p.question ? `PERTANYAAN TIM: ${p.question}\n` : ""}Balas HANYA JSON: {"nada":"3 kata sifat","emosi":"...","musik":"ada/tidak dan perkiraan jenisnya dari data","kejelasan":"penilaian kejelasan ucapan","hook_suara":"apa yang terdengar di 3 detik pertama","jawaban":"jawaban untuk pertanyaan tim atau string kosong","saran":["saran perbaikan suara"]}`,
  });
  return { transkrip: tr.teks, bahasa: tr.bahasa, segmen: tr.segmen, kecepatan: tr.kecepatan, statistik: { dur: info.dur, ...st }, analisa: jsonOf(r.text), model: `${r.engine}:${r.model}` };
}
