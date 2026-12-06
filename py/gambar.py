"""Membuat gambar di CPU runner GitHub dengan model terbuka (bawaan stabilityai/sd-turbo), tanpa layanan luar.
Pemakaian: python3 gambar.py '<json>'  json = {"prompt", "out_dir", "n", "w", "h", "ref" (path gambar acuan, opsional), "strength", "seed"}
Keluaran: daftar path PNG (JSON). Model diunduh dari Hugging Face sekali lalu disimpan cache Actions.
Lisensi sd-turbo: Stability AI Community License (gratis untuk usaha dengan pendapatan di bawah US$1 juta per tahun)."""
import json
import os
import sys

import torch
from diffusers import AutoPipelineForImage2Image, AutoPipelineForText2Image
from PIL import Image

o = json.loads(sys.argv[1])
model = os.environ.get("IMAGE_MODEL") or "stabilityai/sd-turbo"
steps = int(os.environ.get("IMAGE_STEPS") or 4)
torch.set_num_threads(os.cpu_count() or 2)
w, h = int(o.get("w", 512)), int(o.get("h", 512))
n = max(1, min(4, int(o.get("n", 1))))
gen = torch.Generator("cpu").manual_seed(int(o.get("seed") or 0) or torch.seed() % 2**31)
out = []
if o.get("ref"):
    pipe = AutoPipelineForImage2Image.from_pretrained(model, torch_dtype=torch.float32)
    ref = Image.open(o["ref"]).convert("RGB").resize((w, h))
    strength = float(o.get("strength") or 0.6)
    # img2img turbo: steps * strength minimal 1
    st = max(steps, int(round(1 / strength + 0.5)))
    imgs = pipe(prompt=o["prompt"], image=ref, num_inference_steps=st, strength=strength, guidance_scale=0.0, num_images_per_prompt=n, generator=gen).images
else:
    pipe = AutoPipelineForText2Image.from_pretrained(model, torch_dtype=torch.float32)
    imgs = pipe(prompt=o["prompt"], width=w, height=h, num_inference_steps=steps, guidance_scale=0.0, num_images_per_prompt=n, generator=gen).images
for i, im in enumerate(imgs):
    p = os.path.join(o["out_dir"], f"gambar{i + 1}.png")
    im.save(p)
    out.append(p)
print(json.dumps(out))
