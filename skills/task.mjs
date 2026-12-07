// Pintu masuk workflow mcr-task.yml: ambil tugas dari MCR, jalankan skill yang sesuai, kirim hasilnya kembali.
import { call, log } from "../lib/mcr.mjs";
import { stop } from "../lib/ai.mjs";
import bedah from "./bedah.mjs";
import suara from "./suara.mjs";
import analisa from "./analisa.mjs";
import gambar from "./gambar.mjs";
import latar from "./latar.mjs";

const SKILLS = { bedah, suara, analisa, gambar, latar };

let p;
try {
  p = await call("payload");
  const fn = SKILLS[p.task];
  if (!fn) throw new Error(`Skill "${p.task}" belum ada di repo ini. Perbarui repo mcr-skills.`);
  log(`Tugas ${p.task} dimulai`);
  const result = await fn(p);
  await call("done", { ok: true, result });
  log(`Tugas ${p.task} selesai`);
} catch (e) {
  console.error(e);
  const err = String(e?.message || e).slice(0, 400);
  try { await call("done", { ok: false, err }); } catch (e2) { console.error("Gagal melapor ke MCR:", e2.message); }
  process.exitCode = 1;
} finally {
  stop();
}
