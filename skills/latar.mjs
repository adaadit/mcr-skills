// Latar iklan gambar (Kreatif Lab > Gambar, pembuat "Repo GitHub"): pengganti Gemini, semuanya di runner tanpa API.
//   1) bila payload.layout kosong: model AI terbuka membaca gambar acuan + foto produk, menulis teks saran (Indonesia) dan deskripsi latar (Inggris)
//   2) sd-turbo membuat LATAR saja (tanpa teks, logo, produk), lalu diperbesar ke ukuran rasio
//   3) tata letak (bentuk sama dengan Gemini di MCR) dari templat per rasio, warna teks mengikuti terang-gelapnya latar
// payload {brief?, layout?, refs?:[{url}], prod?:{url}, ratio, arahan?}   layout = Buat ulang latar saja (tata letak lama dipakai)
// hasil {layout (+texts), bg:{path,type,size,w,h}, prompt_en, model}
import path from "node:path";
import { download, frames, sh } from "../lib/media.mjs";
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
  let layout = p.layout && typeof p.layout === "object" ? p.layout : null, model = "", texts = null;
  if (!layout) {
    // model kecil tidak andal menghitung posisi dan warna: ia hanya menulis teks saran dan deskripsi latar; posisi dari templat, warna dari latar jadi
    const r = await ask({
      json: true, images: imgs, maxTokens: 600,
      system: "Kamu copywriter iklan gambar Meta dan TikTok di Indonesia. Tulis teks iklan singkat dalam bahasa Indonesia dan deskripsi latar dalam bahasa Inggris.",
      text: `${p.brief || ""}${imgs.length ? "\nGambar terlampir: " + (p.refs?.[0]?.url ? "iklan acuan (tiru suasana dan warnanya, jangan salin teksnya)" : "") + (p.prod?.url ? (p.refs?.[0]?.url ? " lalu " : "") + "foto produk" : "") + "." : ""}
${p.arahan ? "Arahan tim: " + p.arahan : ""}
Contoh jawaban untuk produk lain (jangan disalin):
{"judul":"Kulit cerah tanpa perih","sub":"Toner eksfoliasi lembut untuk tiap hari","poin":["Glycolic Acid 7%","Tanpa alkohol"],"cta":"Beli sekarang","badge":"Baru","bg":"soft pastel pink studio backdrop with gentle shadows and a few rose petals, airy morning light"}
Balas HANYA JSON dengan kunci judul, sub, poin, cta, badge (bahasa Indonesia, judul maksimal 6 kata) dan bg (bahasa Inggris, adegan latar saja tanpa produk, teks, atau orang).`,
    });
    const o = jsonOf(r.text);
    model = r.model;
    // buang kalimat yang menyalin data teknis (rasio, ukuran) atau kata kunci contoh
    const ok = (s) => { const t = String(s || "").trim(); return t && !/\b(rasio|rasional|ratio|\d+:\d+|piksel|px)\b/i.test(t) ? t : ""; };
    texts = { judul: ok(o.judul), sub: ok(o.sub), poin: (Array.isArray(o.poin) ? o.poin : o.poin ? [o.poin] : []).map(ok).filter(Boolean).slice(0, 3), cta: ok(o.cta), badge: ok(o.badge) };
    layout = { bg: String(o.bg || "") };
  }
  let bg = String(layout.bg || "").trim() || "clean soft studio background with gentle gradient and subtle decorative shapes";
  try { bg = await toEnglish(bg); } catch (e) { log("Terjemahan latar gagal:", e.message); }
  let extra = "";
  if (p.arahan) { try { extra = await toEnglish(String(p.arahan)); } catch { extra = ""; } }
  stop(); // RAM untuk model gambar
  const prompt = `${bg}${extra && extra !== p.arahan ? `, ${extra}` : ""}, empty background scene for a product advertisement, calm empty space in the center, no text, no letters, no logo, no product, no people, photorealistic, commercial photography, high quality`.slice(0, 600);
  log(`Prompt latar: ${prompt}`);
  const [img] = await makeImages({ prompt, ratio: p.ratio || "1:1", n: 1 });
  if (texts) {
    const pal = await palette(img.file);
    layout = { ...template(p.ratio || "1:1", pal), bg, texts };
  }
  const { file: _f, ...bgOut } = img;
  return { layout, bg: bgOut, prompt_en: prompt, model: `${model ? model + " + " : ""}${process.env.IMAGE_MODEL || "stabilityai/sd-turbo"}` };
}

// warna rata-rata latar -> teks gelap di latar terang (atau sebaliknya), aksen dari warna latar yang digelapkan/diterangkan
async function palette(file) {
  let rgb = [235, 228, 220];
  try {
    const { out } = await sh("python3", ["-c", "import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1]).convert('RGB').resize((1,1))\nprint(*im.getpixel((0,0)))", file]);
    const v = out.trim().split(/\s+/).map(Number); if (v.length === 3 && v.every((x) => x >= 0)) rgb = v;
  } catch (e) { log("Warna latar tidak terbaca:", e.message); }
  const lum = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2], light = lum > 140;
  const hex = (a) => "#" + a.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, "0")).join("");
  const accent = light ? rgb.map((x) => x * 0.45) : rgb.map((x) => x + (255 - x) * 0.75);
  const accLum = 0.2126 * accent[0] + 0.7152 * accent[1] + 0.0722 * accent[2];
  return { text: light ? "#1f1a17" : "#ffffff", sub: light ? "#3d3530" : "#f1ece8", accent: hex(accent), accentText: accLum > 140 ? "#1f1a17" : "#ffffff" };
}

// posisi dalam persen kanvas, ukuran huruf dalam persen lebar kanvas (bentuk sama dengan tata letak Gemini di MCR)
function template(ratio, pal) {
  const B = (role, x, y, w, align, size, weight, color, bg = "") => ({ role, x, y, w, align, size, weight, color, bg, upper: role === "badge" });
  if (ratio === "9:16") return {
    font: "sans", palette: pal, product: { x: 18, y: 38, w: 64, h: 42 },
    blocks: [B("badge", 35, 5, 30, "center", 3.2, 700, pal.accentText, pal.accent), B("judul", 8, 10, 84, "center", 8.5, 800, pal.text), B("sub", 10, 24, 80, "center", 4, 500, pal.sub),
      B("poin", 12, 30, 76, "center", 3.4, 600, pal.text), B("cta", 25, 86, 50, "center", 4.4, 700, pal.accentText, pal.accent)],
  };
  return {
    font: "sans", palette: pal, product: ratio === "4:5" ? { x: 50, y: 20, w: 45, h: 62 } : { x: 52, y: 16, w: 43, h: 68 },
    blocks: [B("badge", 6, 7, 30, "left", 2.6, 700, pal.accentText, pal.accent), B("judul", 6, 15, 42, "left", 7, 800, pal.text), B("sub", 6, ratio === "4:5" ? 40 : 44, 40, "left", 3.3, 500, pal.sub),
      B("poin", 6, ratio === "4:5" ? 54 : 58, 40, "left", 3, 600, pal.text), B("cta", 6, ratio === "4:5" ? 82 : 80, 36, "left", 3.4, 700, pal.accentText, pal.accent)],
  };
}
