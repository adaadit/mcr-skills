// Mesin AI untuk skill: model terbuka yang berjalan DI RUNNER GitHub lewat llama.cpp (llama-server). Tanpa API, tanpa kunci, tanpa kuota.
// Bawaan: Qwen2.5-VL-3B-Instruct (Apache 2.0), bisa melihat gambar dan menulis bahasa Indonesia.
// Model dan program llama.cpp diunduh sekali lalu disimpan cache Actions (lihat scripts/setup.sh).
// Ganti model lewat variabel repo LLM_REPO, LLM_FILE, LLM_MMPROJ (repo GGUF di Hugging Face).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import http from "node:http";
import { log } from "./mcr.mjs";

const E = process.env;
const HOME = path.join(os.homedir(), ".cache", "llama");
const REPO = E.LLM_REPO || "ggml-org/Qwen2.5-VL-3B-Instruct-GGUF";
const FILE = E.LLM_FILE || "Qwen2.5-VL-3B-Instruct-Q4_K_M.gguf";
const MMPROJ = E.LLM_MMPROJ || "mmproj-Qwen2.5-VL-3B-Instruct-Q8_0.gguf";
const PORT = 8089;
export const modelName = () => FILE.replace(/\.gguf$/, "");

export function jsonOf(text) {
  const s = String(text || "").replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a < 0 || b <= a) throw new Error(`Jawaban AI bukan JSON: ${s.slice(0, 200)}`);
  return JSON.parse(s.slice(a, b + 1));
}

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function fetchFile(name) {
  const f = path.join(HOME, "models", name);
  if (fs.existsSync(f) && fs.statSync(f).size > 1e6) return f;
  fs.mkdirSync(path.dirname(f), { recursive: true });
  log(`Mengunduh model ${name}`);
  const r = await fetch(`https://huggingface.co/${REPO}/resolve/main/${name}`);
  if (!r.ok) throw new Error(`Model ${name} tidak bisa diunduh (${r.status}).`);
  const tmp = f + ".part", out = fs.createWriteStream(tmp);
  for await (const c of r.body) out.write(c);
  await new Promise((ok) => out.end(ok));
  fs.renameSync(tmp, f);
  return f;
}

let server = null;
async function start() {
  if (server) return;
  const bin = path.join(HOME, "bin", "llama-server");
  if (!fs.existsSync(bin)) throw new Error("llama-server belum terpasang (jalankan scripts/setup.sh).");
  const [m, p] = await Promise.all([fetchFile(FILE), fetchFile(MMPROJ)]);
  const threads = String(Math.max(1, os.cpus().length));
  log(`Menyalakan ${modelName()} (${threads} CPU)`);
  server = spawn(bin, ["-m", m, "--mmproj", p, "--port", String(PORT), "--host", "127.0.0.1", "-c", "16384", "-t", threads, "--temp", "0.3", "--no-webui"], { stdio: ["ignore", "ignore", "pipe"], env: { ...E, LD_LIBRARY_PATH: `${path.dirname(bin)}:${E.LD_LIBRARY_PATH || ""}` } });
  let err = "";
  server.stderr.on("data", (d) => { err = (err + d).slice(-3000); });
  server.on("exit", (c) => { if (c) log(`llama-server berhenti (${c}): ${err.slice(-500)}`); server = null; });
  process.on("exit", () => server?.kill());
  for (let i = 0; i < 180; i++) {
    await sleep(1000);
    if (!server) throw new Error("llama-server gagal menyala: " + err.slice(-400));
    const ok = await fetch(`http://127.0.0.1:${PORT}/health`).then((r) => r.ok).catch(() => false);
    if (ok) return;
  }
  throw new Error("llama-server terlalu lama menyala.");
}
export function stop() { server?.kill(); server = null; }

function post(p, body) {
  return new Promise((ok, no) => {
    const data = Buffer.from(JSON.stringify(body));
    const rq = http.request({ host: "127.0.0.1", port: PORT, path: p, method: "POST", headers: { "content-type": "application/json", "content-length": data.length } }, (res) => {
      let s = "";
      res.on("data", (c) => { s += c; });
      res.on("end", () => { let j = {}; try { j = JSON.parse(s); } catch { j = { error: { message: s.slice(0, 200) } }; } ok({ status: res.statusCode, j }); });
    });
    rq.setTimeout(45 * 60000, () => rq.destroy(new Error("AI lebih dari 45 menit")));
    rq.on("error", no);
    rq.end(data);
  });
}

// Tanya AI. images = [{mime, b64}] (maks 8)
export async function ask({ system = "", text, images = [], json = false, maxTokens = 2000 }) {
  await start();
  const imgs = images.slice(0, 8);
  log(`AI: ${modelName()} di runner${imgs.length ? ` + ${imgs.length} gambar` : ""}`);
  const content = imgs.length ? [...imgs.map((i) => ({ type: "image_url", image_url: { url: `data:${i.mime};base64,${i.b64}` } })), { type: "text", text }] : text;
  const body = { messages: [...(system ? [{ role: "system", content: system }] : []), { role: "user", content }], max_tokens: maxTokens, temperature: 0.3, ...(json ? { response_format: { type: "json_object" } } : {}) };
  const t0 = Date.now();
  let last;
  for (let i = 0; i < 2; i++) {
    try {
      // node:http tanpa batas waktu tunggu (fetch bawaan Node berhenti setelah 5 menit menunggu jawaban, padahal CPU runner bisa lebih lama)
      const r = await post(`/v1/chat/completions`, body);
      const t = r.j.choices?.[0]?.message?.content;
      if (r.status !== 200 || !t) throw new Error(r.j.error?.message || `llama-server ${r.status}`);
      if (json) jsonOf(t);
      log(`AI selesai dalam ${Math.round((Date.now() - t0) / 1000)} dtk`);
      return { text: t, engine: "llama.cpp", model: modelName() };
    } catch (e) { last = e; log(`AI gagal (${e.message}), coba lagi`); }
  }
  throw new Error(`Model AI di runner gagal menjawab: ${last?.message}`);
}
