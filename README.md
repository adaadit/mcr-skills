# mcr-skills

Skill untuk Marketers Control Room (MCR). Semua tugas dikerjakan di GitHub Actions. Tidak butuh kunci API dari Gemini, OpenAI, atau penyedia lain.

| Bagian | Alat | Berjalan di |
|---|---|---|
| AI (membaca gambar dan teks) | GitHub Copilot CLI dengan langganan Copilot Anda (secret `COPILOT_GITHUB_TOKEN`). GitHub Models sudah dihentikan GitHub pada 30 Juli 2026. | Layanan GitHub |
| Transkrip suara | faster-whisper (`small`) | Runner GitHub |
| Statistik suara (kenyaringan, jeda, kecepatan bicara) | ffmpeg | Runner GitHub |
| Potongan gambar video, gerak kamera, subtitle, musik | ffmpeg | Runner GitHub |
| Suara ucapan bahasa Indonesia | Piper (`id_ID-news_tts-medium`), cadangan espeak-ng | Runner GitHub |
| Membuat gambar | `stabilityai/sd-turbo` (CPU) | Runner GitHub |
| Mengambil video dari link TikTok, Instagram, YouTube | yt-dlp | Runner GitHub |

## Skill

| Skill | Dipakai di MCR | Isi |
|---|---|---|
| `skills/bedah.mjs` | Bedah Konten, Model AI **Repo GitHub** | Menonton video lengkap: 8 potongan gambar, transkrip, dan statistik suara. Lalu mengisi kolom bedah (hook, angle, alur, transkrip, risiko, dan lainnya). |
| `skills/build.mjs` | AI Studio › Hasil › **Build video di repo** | Video bersuara dari scene proyek: klip atau foto dengan gerak kamera, suara MCR atau Piper, subtitle, teks layar, dan musik yang otomatis mengecil saat ada ucapan. |
| `skills/suara.mjs` | Tugas `suara` | Transkrip dengan waktu, statistik suara, dan penilaian nada, emosi, musik, kejelasan, serta saran. |
| `skills/analisa.mjs` | Tugas `analisa` | Analisis bebas untuk gambar, video, dan suara dengan satu pertanyaan. |
| `skills/gambar.mjs` | Tugas `gambar` | Gambar dari teks, atau dari gambar acuan (img2img), lalu diperbesar ke 1080 px. |

Belum ada tombol di MCR untuk tugas `suara`, `analisa`, dan `gambar`, tapi skill-nya sudah siap dipanggil MCR lewat workflow `mcr-task.yml`.

## Cara memasang

1. Di MCR, buka **Koneksi API › GitHub (repo skill)** dan tambah koneksi:
   - **Token:** fine-grained personal access token untuk repo ini saja, dengan izin repo Actions, Contents, Workflows, dan Secrets: Read and write, plus izin akun **Copilot Requests**.
   - **Repo:** `nama-akun/mcr-skills`
   - **Perintah build video:** `bash scripts/setup.sh && node skills/build.mjs`
2. Tekan **Simpan koneksi**, lalu **Pasang workflow ke repo**. MCR akan menulis `.github/workflows/mcr-build.yml` dan `.github/workflows/mcr-task.yml`.
3. Tekan **Kirim token Copilot ke repo**. Token disimpan sebagai secret `COPILOT_GITHUB_TOKEN`.
4. Tekan **Tes koneksi**.

## Pengaturan opsional

Atur di Settings › Secrets and variables › Actions › **Variables**:

| Variabel | Bawaan | Fungsi |
|---|---|---|
| `COPILOT_MODEL` | pilihan Copilot | Model Copilot, misalnya `gpt-5-mini` agar tidak memakai kuota premium. |
| `WHISPER_MODEL` | `small` | `base` lebih cepat, `medium` lebih akurat tapi lebih lambat. |
| `IMAGE_MODEL` | `stabilityai/sd-turbo` | Model gambar dari Hugging Face yang bisa berjalan di CPU. |
| `PIPER_VOICE` | `id_ID-news_tts-medium` | Suara Piper. |

## Batasan

- **Kuota Copilot:** setiap bedah dan analisa memakai satu permintaan Copilot dari langganan Anda. Model premium mengurangi kuota premium bulanan.
- **Menit Actions:** repo privat memakai kuota menit gratis bulanan akun GitHub. Bedah biasanya 3 sampai 8 menit. Membuat gambar pertama kali lebih lama karena model diunduh, setelah itu disimpan di cache.
- **AI tidak mendengar suara langsung:** suara dibaca lewat transkrip Whisper dan statistik ffmpeg. Isi ucapan terbaca, tetapi jenis musik hanya diperkirakan.
- **Lisensi:** sd-turbo memakai Stability AI Community License, gratis untuk usaha dengan pendapatan di bawah US$1 juta per tahun. Lisensi data suara Piper Indonesia mengikuti datasetnya; cek `MODEL_CARD` sebelum dipakai untuk iklan komersial.

## Kontrak dengan MCR

- **Tugas (`mcr-task.yml`):**
  1. `node skills/task.mjs` mengambil data dengan `POST $MCR_API {action:"payload", job, token}`.
  2. Hasil diunggah dengan `action:"upload"`, yang mengembalikan link PUT bertanda tangan.
  3. Selesai dilaporkan dengan `action:"done"` berisi `{ok, result | err}`.
- **Build video (`mcr-build.yml`):** data proyek ada di `$MCR_PAYLOAD`, dan MP4 ditulis ke `$MCR_OUTPUT` (maksimal 100 MB).

Token MCR berlaku sekali pakai dan disembunyikan dari log.
