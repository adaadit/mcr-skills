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
  const [w, h, W, H] = SIZE[p.ratio] || SIZE["1:1"];
  let ref = "";
  if (p.refs?.[0]?.url) ref = (await download(p.refs[0].url, path.join(WORK, "acuan"))).file;
  // sd-turbo hanya paham bahasa Inggris: model AI di runner menerjemahkan dan merapikan deskripsi lebih dulu, lalu dimatikan agar RAM lega
  let en = prompt;
  try {
    const r = await ask({ text: `Rewrite this image description as one concise English prompt for Stable Diffusion (subject, setting, lighting, style, camera). Keep brand and product names as written. Reply with the prompt only, no quotes.\n\n${prompt}`, maxTokens: 160 });
    en = r.text.replace(/^["'\s]+|["'\s]+$/g, "").split("\n")[0].slice(0, 400) || prompt;
  } catch (e) { log("Terjemahan deskripsi gagal, memakai teks asli:", e.message); }
  stop();
  log(`Prompt: ${en}`);
  log(`Membuat ${p.n || 1} gambar ${w}x${h}${ref ? " dari acuan" : ""}`);
  const { out } = await sh("python3", [path.resolve("py/gambar.py"), JSON.stringify({ prompt: en, out_dir: WORK, n: p.n || 1, w, h, ref, strength: p.strength, seed: p.seed })], { quiet: false });
  const files = JSON.parse(out.slice(out.lastIndexOf("[")));
  const images = [];
  for (const f of files) {
    let src = f, ww = w, hh = h;
    if (p.upscale !== false) {
      src = f.replace(/\.png$/, "-besar.png");
      await sh("ffmpeg", ["-y", "-i", f, "-vf", `scale=${W}:${H}:flags=lanczos,unsharp=5:5:0.6`, src]);
      ww = W; hh = H;
    }
    images.push({ ...(await upload(src, "image/png")), w: ww, h: hh });
  }
  return { images, prompt_en: en, model: process.env.IMAGE_MODEL || "stabilityai/sd-turbo" };
}
