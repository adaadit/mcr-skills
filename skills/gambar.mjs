// Membuat gambar di runner GitHub dengan model terbuka (py/gambar.py, bawaan stabilityai/sd-turbo di CPU). Tanpa kunci API.
// payload {prompt, ratio?: "1:1"|"4:5"|"9:16"|"16:9", refs?:[{url}], n?: 1-4, strength?: 0.3-0.9, upscale?: true}
//   refs[0] dipakai sebagai acuan (img2img). Gambar dibuat di ukuran kecil (kelipatan 64, sisi terpanjang 768) lalu diperbesar dengan ffmpeg.
// hasil {images:[{path, type, size, w, h}], model}
import path from "node:path";
import { download, sh } from "../lib/media.mjs";
import { upload, WORK, log } from "../lib/mcr.mjs";
import { ask, stop } from "../lib/ai.mjs";

const SIZE = { "1:1": [512, 512, 1080, 1080], "4:5": [512, 640, 1080, 1350], "9:16": [448, 768, 1080, 1920], "16:9": [768, 448, 1920, 1080] };

export default async function gambar(p) {
  const prompt = String(p.prompt || "").trim();
  if (!prompt) throw new Error("Deskripsi gambar kosong.");
  let ref = "";
  if (p.refs?.[0]?.url) ref = (await download(p.refs[0].url, path.join(WORK, "acuan"))).file;
  // sd-turbo hanya paham bahasa Inggris: model AI di runner menerjemahkan dan merapikan deskripsi lebih dulu, lalu dimatikan agar RAM lega
  let en = prompt;
  try {
    // contoh singkat supaya model kecil benar-benar menerjemahkan, bukan mengulang teks Indonesia
    const r = await ask({
      system: "You translate Indonesian image descriptions into English Stable Diffusion prompts. Always answer in English only, one line, no quotes, no explanation.",
      text: `Indonesian: Perempuan muda tersenyum memegang serum di kamar mandi, cahaya alami\nEnglish: young Indonesian woman smiling holding a serum bottle in a bright bathroom, natural window light, photorealistic, soft focus background\n\nIndonesian: ${prompt}\nEnglish:`,
      maxTokens: 160,
    });
    const t = r.text.replace(/^(english:)?["'\s]+|["'\s]+$/gi, "").split("\n")[0].slice(0, 400);
    const indo = /\b(dan|dengan|di|yang|atas|untuk|cahaya|meja|botol)\b/i;
    if (t && !indo.test(t)) en = `${t}, high quality, detailed`;
    else log("Model tidak menerjemahkan, memakai teks asli:", t);
  } catch (e) { log("Terjemahan deskripsi gagal, memakai teks asli:", e.message); }
  stop();
  log(`Prompt: ${en}`);
  const images = (await makeImages({ prompt: en, ratio: p.ratio, n: p.n, ref, strength: p.strength, seed: p.seed, upscale: p.upscale })).map(({ file: _f, ...x }) => x);
  return { images, prompt_en: en, model: process.env.IMAGE_MODEL || "stabilityai/sd-turbo" };
}

// dipakai juga skill latar: prompt bahasa Inggris -> gambar PNG diunggah ke MCR -> [{path, type, size, w, h}]
export async function makeImages({ prompt, ratio, n = 1, ref = "", strength, seed, upscale = true }) {
  const [w, h, W, H] = SIZE[ratio] || SIZE["1:1"];
  log(`Membuat ${n} gambar ${w}x${h}${ref ? " dari acuan" : ""}`);
  const { out } = await sh("python3", [path.resolve("py/gambar.py"), JSON.stringify({ prompt, out_dir: WORK, n, w, h, ref, strength, seed })], { quiet: false });
  const files = JSON.parse(out.slice(out.lastIndexOf("[")));
  const images = [];
  for (const f of files) {
    let src = f, ww = w, hh = h;
    if (upscale !== false) {
      src = f.replace(/\.png$/, "-besar.png");
      await sh("ffmpeg", ["-y", "-i", f, "-vf", `scale=${W}:${H}:flags=lanczos,unsharp=5:5:0.6`, src]);
      ww = W; hh = H;
    }
    images.push({ ...(await upload(src, "image/png")), w: ww, h: hh, file: src });
  }
  return images;
}
