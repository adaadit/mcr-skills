// Mesin AI untuk skill: GitHub Copilot CLI dengan langganan Copilot pemilik repo (GitHub Models sudah dihentikan GitHub pada 30 Juli 2026).
// Login lewat secret repo COPILOT_GITHUB_TOKEN: fine-grained personal access token dengan izin akun "Copilot Requests"
// (MCR bisa mengirimnya dari Koneksi API > GitHub). Tidak ada kunci API penyedia lain.
// Copilot dijalankan tanpa alat (tidak bisa menjalankan perintah atau membuka file), gambar dikirim sebagai lampiran.
// Model bisa diganti lewat variabel repo COPILOT_MODEL (bawaan: pilihan Copilot).
import fs from "node:fs";
import path from "node:path";
import { sh } from "./media.mjs";
import { WORK, log } from "./mcr.mjs";

const E = process.env;
export const modelName = () => E.COPILOT_MODEL || "Copilot";

export function jsonOf(text) {
  const s = String(text || "").replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a < 0 || b <= a) throw new Error(`Jawaban AI bukan JSON: ${s.slice(0, 200)}`);
  return JSON.parse(s.slice(a, b + 1));
}

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Tanya AI. images = [{mime, b64, file?}] (maks 10 lampiran)
export async function ask({ system = "", text, images = [], json = false }) {
  if (!E.COPILOT_GITHUB_TOKEN) throw new Error("Secret COPILOT_GITHUB_TOKEN belum ada di repo. Di MCR buka Koneksi API > GitHub, beri token izin akun Copilot Requests, lalu tekan Kirim token Copilot ke repo.");
  const dir = path.join(WORK, "lampiran");
  fs.mkdirSync(dir, { recursive: true });
  const files = images.slice(0, 10).map((im, i) => {
    if (im.file && fs.existsSync(im.file)) return im.file;
    const f = path.join(dir, `g${i}.${String(im.mime).split("/")[1] === "png" ? "png" : "jpg"}`);
    fs.writeFileSync(f, Buffer.from(im.b64, "base64"));
    return f;
  });
  const prompt = `${system ? system + "\n\n" : ""}${files.length ? `Ada ${files.length} gambar terlampir, urut sesuai urutan lampiran.\n\n` : ""}${text}${json ? "\n\nBalas HANYA dengan satu objek JSON, tanpa teks lain dan tanpa blok kode." : ""}`;
  const args = ["-p", prompt, "-s", "--no-color", "--no-custom-instructions", "--disable-builtin-mcps", "--available-tools", ...(E.COPILOT_MODEL ? ["--model", E.COPILOT_MODEL] : []), ...files.flatMap((f) => ["--attachment", f])];
  log(`AI: Copilot CLI ${modelName()}${files.length ? ` + ${files.length} gambar` : ""}`);
  let last;
  for (let i = 0; i < 3; i++) {
    try {
      const { out } = await sh("copilot", args);
      const t = out.trim();
      if (!t) throw new Error("Copilot tidak menjawab.");
      if (json) jsonOf(t);
      return { text: t, engine: "copilot", model: modelName() };
    } catch (e) {
      last = new Error(/auth|token|401|403|login/i.test(e.message) ? `Copilot menolak token (${e.message.slice(-200)}). Pastikan token punya izin akun Copilot Requests dan akun punya langganan Copilot.`
        : /quota|limit|429|premium/i.test(e.message) ? `Batas pemakaian Copilot tercapai: ${e.message.slice(-200)}` : `Copilot gagal: ${e.message.slice(-300)}`);
      if (/menolak token|Batas pemakaian/.test(last.message)) throw last;
      log(`Copilot gagal, coba lagi ${i + 1}: ${e.message.slice(-200)}`);
      await sleep(5000 * (i + 1));
    }
  }
  throw last;
}
