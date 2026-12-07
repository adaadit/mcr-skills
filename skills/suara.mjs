// Analisis suara dari video atau file audio: transkrip dengan waktu, statistik suara, dan penilaian AI.
// payload {media:{url}|{link}, question?}
// hasil {transkrip, bahasa, segmen, kecepatan, statistik, analisa:{nada, emosi, musik, kejelasan, hook_suara, jawaban, saran[]}, model}
// Model kecil cenderung menyalin contoh: kolom yang bisa dihitung (kecepatan, musik, 3 detik pertama) diisi dari data, AI hanya menilai sisanya.
import { ask, jsonOf } from "../lib/ai.mjs";
import { audioStats, audioWav, fmtT, getMedia, probe, transcribe } from "../lib/media.mjs";

const BAD = /^(\.{2,}|-|tidak diketahui|n\/a|3 kata sifat|kata sifat.*|ada\/tidak.*|apa yang terdengar.*|penilaian .*|jawaban .*|saran perbaikan.*)$/i;
const clean = (v) => { const s = String(v ?? "").trim(); return s && !BAD.test(s) ? s : ""; };

export default async function suara(p) {
  const file = await getMedia(p.media, "audio");
  const info = await probe(file);
  if (!info.audio) throw new Error("File ini tidak punya suara.");
  const wav = await audioWav(file);
  const [tr, st] = await Promise.all([transcribe(wav), audioStats(wav, info.dur)]);
  const k = tr.kecepatan || 0;
  const tempo = !k ? "tidak ada ucapan" : k > 175 ? `cepat (${k} kata per menit)` : k < 120 ? `pelan (${k} kata per menit)` : `sedang (${k} kata per menit)`;
  const rasio = st.rasioHening ?? 0;
  const musik = rasio < 0.05 && (st.lra ?? 99) < 9 ? "kemungkinan ada musik latar sepanjang video (hampir tidak ada hening)" : rasio > 0.25 ? "kemungkinan tanpa musik latar (banyak hening)" : "belum pasti; ada sedikit jeda hening";
  const hook = tr.segmen.filter((s) => s.a < 3).map((s) => s.t).join(" ").trim();
  const r = await ask({
    json: true,
    system: "Kamu audio director iklan di Indonesia. Kamu menilai suara sebuah konten dari transkrip dan data suaranya. Jawab dalam bahasa Indonesia, singkat dan spesifik untuk konten ini.",
    text: `DATA KONTEN
Durasi: ${info.dur.toFixed(1)} detik
Kecepatan bicara: ${tempo}
Kenyaringan: ${st.lufs ?? "?"} LUFS (iklan media sosial idealnya sekitar -14), rentang dinamis ${st.lra ?? "?"} LU, hening ${st.hening} detik
Perkiraan musik: ${musik}
Ucapan di 3 detik pertama: ${hook || "(tidak ada ucapan)"}
TRANSKRIP:
${tr.segmen.map((s) => `[${fmtT(s.a)}-${fmtT(s.b)}] ${s.t}`).join("\n") || "(tidak ada ucapan)"}
${p.question ? `\nPERTANYAAN TIM: ${p.question}\n` : ""}
Tulis penilaianmu sendiri dalam JSON dengan kunci berikut:
- nada: tiga kata sifat yang menggambarkan cara bicara di konten ini, dipisah koma
- emosi: emosi utama yang ingin dibangkitkan
- kejelasan: seberapa jelas ucapannya dan alasannya
- hook_suara: penilaian apakah 3 detik pertama cukup menarik dan kenapa
- jawaban: ${p.question ? "jawaban langsung untuk pertanyaan tim" : "string kosong"}
- saran: daftar 2 sampai 4 saran perbaikan suara yang konkret
Balas HANYA objek JSON.`,
  });
  const a = jsonOf(r.text);
  const analisa = {
    nada: clean(a.nada), emosi: clean(a.emosi), kejelasan: clean(a.kejelasan), hook_suara: clean(a.hook_suara),
    jawaban: p.question ? clean(a.jawaban) : "", musik, tempo, hook,
    saran: [...new Set((Array.isArray(a.saran) ? a.saran : []).map(clean).filter(Boolean))].slice(0, 5),
  };
  return { transkrip: tr.teks, bahasa: tr.bahasa, segmen: tr.segmen, kecepatan: k, statistik: { dur: info.dur, ...st }, analisa, model: `${r.engine}:${r.model}` };
}
