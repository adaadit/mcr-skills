// Mesin AI untuk skill: GitHub Models (milik GitHub, gratis dalam batas harian akun GitHub).
// Dipanggil dengan GITHUB_TOKEN bawaan Actions (izin "models: read" di workflow), jadi tidak ada kunci API penyedia lain.
// Model bisa diganti lewat variabel repo GH_MODEL (Settings > Secrets and variables > Actions > Variables), bawaan openai/gpt-4.1.
// Model ini melihat gambar (potongan video) dan membaca teks (transkrip Whisper); suara tidak dikirim ke AI.
import { log } from "./mcr.mjs";

const E = process.env;
const URL = "https://models.github.ai/inference/chat/completions";
export const modelName = () => E.GH_MODEL || "openai/gpt-4.1";

export function jsonOf(text) {
  const s = String(text || "").replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a < 0 || b <= a) throw new Error(`Jawaban AI bukan JSON: ${s.slice(0, 200)}`);
  return JSON.parse(s.slice(a, b + 1));
}

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Tanya AI. images = [{mime, b64}] (maks 8 dipakai, detail rendah agar muat di batas token gratis)
export async function ask({ system = "", text, images = [], json = false }) {
  if (!E.GITHUB_TOKEN) throw new Error("GITHUB_TOKEN tidak ada. Jalankan lewat workflow MCR (izin models: read).");
  const model = modelName(), imgs = images.slice(0, 8);
  log(`AI: GitHub Models ${model}${imgs.length ? ` + ${imgs.length} gambar` : ""}`);
  const content = imgs.length ? [...imgs.map((i) => ({ type: "image_url", image_url: { url: `data:${i.mime};base64,${i.b64}`, detail: "low" } })), { type: "text", text }] : text;
  const body = { model, messages: [...(system ? [{ role: "system", content: system }] : []), { role: "user", content }], temperature: 0.3, ...(json ? { response_format: { type: "json_object" } } : {}) };
  let last;
  for (let i = 0; i < 4; i++) {
    const r = await fetch(URL, { method: "POST", headers: { authorization: `Bearer ${E.GITHUB_TOKEN}`, "content-type": "application/json" }, signal: AbortSignal.timeout(300000), body: JSON.stringify(body) }).catch((e) => ({ ok: false, status: 0, json: async () => ({ message: e.message }) }));
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.choices?.[0]?.message?.content) return { text: j.choices[0].message.content, engine: "github", model };
    const msg = j.error?.message || j.message || `status ${r.status}`;
    last = new Error(r.status === 429 ? `Batas harian GitHub Models tercapai (${msg}). Coba lagi nanti, atau ganti GH_MODEL ke model dengan batas lebih longgar (mis. openai/gpt-4.1-mini).`
      : r.status === 401 || r.status === 403 ? `GitHub Models menolak token (${msg}). Pastikan workflow punya izin models: read.`
      : `GitHub Models ${model}: ${msg}`);
    if (r.status && r.status < 500 && r.status !== 429) throw last;
    log(`GitHub Models sibuk (${msg}), coba lagi ${i + 1}`);
    await sleep(8000 * (i + 1));
  }
  throw last;
}
