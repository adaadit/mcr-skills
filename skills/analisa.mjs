// Analisis bebas gambar, video, dan suara dengan satu pertanyaan atau instruksi (GitHub Copilot + Whisper, tanpa kunci API lain).
// payload {media:[{url}|{link}], question, json?:true}
// hasil {answer (teks) atau data (JSON), model}
import { ask, jsonOf } from "../lib/ai.mjs";
import { audioStats, audioWav, fmtT, frames, getMedia, probe, transcribe } from "../lib/media.mjs";

export default async function analisa(p) {
  const list = (Array.isArray(p.media) ? p.media : p.media ? [p.media] : []).slice(0, 6);
  if (!list.length) throw new Error("Tidak ada media untuk dianalisis.");
  const images = [], notes = [];
  const per = Math.max(1, Math.floor(8 / list.length));
  for (const [i, m] of list.entries()) {
    const file = await getMedia(m, `m${i}`);
    const info = await probe(file);
    const still = !info.video || info.dur < 0.5;
    if (info.video) {
      const s = await frames(file, still ? 0 : info.dur, still ? 1 : per);
      images.push(...s);
      notes.push(`Media ${i + 1}: ${still ? "gambar" : `video ${info.dur.toFixed(1)} dtk, potongan gambar pada detik ${s.map((x) => x.t).join(", ")}`}.`);
    } else notes.push(`Media ${i + 1}: audio ${info.dur.toFixed(1)} dtk.`);
    if (info.audio && !still) {
      const wav = await audioWav(file);
      const [tr, st] = await Promise.all([transcribe(wav).catch(() => null), audioStats(wav, info.dur).catch(() => null)]);
      if (tr) notes.push(`Transkrip media ${i + 1} (${tr.kecepatan} kata/menit):\n${tr.segmen.map((s) => `[${fmtT(s.a)}-${fmtT(s.b)}] ${s.t}`).join("\n") || "(tanpa ucapan)"}`);
      if (st) notes.push(`Suara media ${i + 1}: ${st.lufs ?? "?"} LUFS, hening ${st.hening} dtk.`);
    }
  }
  const r = await ask({
    json: !!p.json, images,
    text: `${p.question || "Analisis media ini untuk tim marketing: isi, pesan, kekuatan, kelemahan, dan saran."}\n\nDATA MEDIA (gambar terlampir berurutan; suara dalam bentuk transkrip):\n${notes.join("\n\n")}\n\nJawab dalam bahasa Indonesia${p.json ? ", HANYA satu objek JSON" : ""}.`,
  });
  return p.json ? { data: jsonOf(r.text), model: r.model } : { answer: r.text, model: r.model };
}
