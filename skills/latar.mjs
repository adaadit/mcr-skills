// Latar iklan gambar (Kreatif Lab > Gambar, pembuat "Repo GitHub"): pengganti Gemini, semuanya di runner tanpa API.
//   1) bila payload.layout kosong: model AI terbuka membaca gambar acuan + foto produk dan menulis tata letak JSON
//      (instruksi dan bentuk JSON sama dengan yang dipakai Gemini di MCR, dikirim di payload.prompt)
//   2) sd-turbo membuat LATAR saja (tanpa teks, logo, produk), lalu diperbesar ke ukuran rasio
// payload {prompt?, layout?, refs?:[{url}], prod?:{url}, ratio, arahan?}
// hasil {layout, bg:{path,type,size,w,h}, prompt_en, model}
import path from "node:path";
import { download, frames } from "../lib/media.mjs";
import { WORK, log } from "../lib/mcr.mjs";
import { ask, jsonOf, stop } from "../lib/ai.mjs";
import { makeImages } from "./gambar.mjs";

const INDO = /\b(dan|dengan|di|yang|atas|untuk|latar|cahaya|warna|kosong|tanpa)\b/i;

async function toEnglish(t) {
  if (!INDO.test(t)) return t;
  const r = await ask({
    system: "You translate Indonesian image descriptions into English Stable Diffusion prompts. Always answer in English only, one line, no quotes, no explanation.",
    text: `Indonesian: latar pantai pagi, nuansa biru muda, kelopak mawar\nEnglish: morning beach background, soft light blue tones, scattered rose petals, airy, photorealistic\n\nIndonesian: ${t}\nEnglish:`,
    maxTokens: 160,
  });
  const e = r.text.replace(/^(english:)?["'\s]+|["'\s]+$/gi, "").split("\n")[0].slice(0, 400);
  return e && !INDO.test(e) ? e : t;
}

export default async function latar(p) {
  const imgs = [];
  for (const [i, m] of [p.refs?.[0], p.prod].entries()) {
    if (!m?.url) continue;
    try {
      const f = (await download(m.url, path.join(WORK, `in${i}`))).file;
      imgs.push(...(await frames(f, 0, 1, 768)));
    } catch (e) { log(`Gambar ${i ? "produk" : "acuan"} tidak bisa dibaca:`, e.message); }
  }
  let layout = p.layout && typeof p.layout === "object" ? p.layout : null, model = "";
  if (!layout) {
    if (!p.prompt) throw new Error("Instruksi tata letak kosong.");
    const r = await ask({ text: `${p.prompt}\n\nBalas HANYA satu objek JSON.`, images: imgs, json: true, maxTokens: 1500 });
    layout = jsonOf(r.text);
    model = r.model;
  }
  let bg = String(layout.bg || "").trim() || "clean soft studio background with gentle gradient and subtle decorative shapes";
  try { bg = await toEnglish(bg); } catch (e) { log("Terjemahan latar gagal:", e.message); }
  let extra = "";
  if (p.arahan) { try { extra = await toEnglish(String(p.arahan)); } catch { extra = ""; } }
  stop(); // RAM untuk model gambar
  const prompt = `${bg}${extra && extra !== p.arahan ? `, ${extra}` : ""}, empty background scene for a product advertisement, calm empty space in the center, no text, no letters, no logo, no product, no people, photorealistic, commercial photography, high quality`.slice(0, 600);
  log(`Prompt latar: ${prompt}`);
  const [img] = await makeImages({ prompt, ratio: p.ratio || "1:1", n: 1 });
  return { layout, bg: img, prompt_en: prompt, model: `${model ? model + " + " : ""}${process.env.IMAGE_MODEL || "stabilityai/sd-turbo"}` };
}
