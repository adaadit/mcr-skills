// Klien API MCR (fungsi aibuild). Setiap panggilan membawa token sekali pakai dari MCR (input workflow), jadi repo tidak menyimpan rahasia MCR.
import fs from "node:fs";
import path from "node:path";

export const ENV = {
  api: process.env.MCR_API || "",
  job: process.env.MCR_JOB || "",
  token: process.env.MCR_TOKEN || "",
  run: process.env.MCR_RUN || "",
};
export const WORK = path.resolve(process.env.MCR_WORK || ".mcr");
fs.mkdirSync(WORK, { recursive: true });

export async function call(action, extra = {}) {
  if (!ENV.api || !ENV.job || !ENV.token) throw new Error("MCR_API, MCR_JOB, dan MCR_TOKEN belum diisi (workflow dijalankan dari MCR).");
  let last;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(ENV.api, {
        method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(60000),
        body: JSON.stringify({ action, job: ENV.job, token: ENV.token, run: ENV.run, ...extra }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw Object.assign(new Error(j.error || `MCR menjawab ${r.status}`), { status: r.status });
      return j;
    } catch (e) {
      last = e;
      if (e.status && e.status < 500) throw e;
      await new Promise((ok) => setTimeout(ok, 2000 * (i + 1)));
    }
  }
  throw last;
}

// unggah file hasil (gambar, audio, video) ke MCR lewat link bertanda tangan; kembali {path}
export async function upload(file, type, name = path.basename(file)) {
  const size = fs.statSync(file).size;
  const u = await call("upload", { size, type, name });
  const r = await fetch(u.url, { method: "PUT", headers: { "content-type": type }, body: fs.readFileSync(file) });
  if (!r.ok) throw new Error(`Unggah ${name} ke MCR gagal (${r.status}): ${(await r.text()).slice(0, 200)}`);
  return { path: u.path, size, type };
}

export const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
