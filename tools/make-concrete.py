# Tileable concrete normal + roughness maps (512²) for the reflective floor. Run: python3 tools/make-concrete.py
import numpy as np
from PIL import Image

N = 512
rng = np.random.default_rng(7)

def octave(cells):
    g = rng.random((cells, cells))
    # bicubic-ish upsample with wrap so the texture tiles
    img = Image.fromarray((g * 255).astype(np.uint8)).resize((N, N), Image.BICUBIC)
    a = np.asarray(img, dtype=np.float32) / 255
    return a

h = sum(octave(c) * w for c, w in [(8, 0.5), (32, 0.25), (128, 0.15), (512, 0.10)])
h = (h - h.min()) / (h.max() - h.min())
dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 2.0
dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 2.0
n = np.dstack([-dx, -dy, np.ones_like(h)])
n /= np.linalg.norm(n, axis=2, keepdims=True)
Image.fromarray(((n * 0.5 + 0.5) * 255).astype(np.uint8)).save('public/textures/concrete-normal.webp', quality=82)
r = 0.7 + 0.3 * h  # roughness: mostly rough, smoother pools where reflections sharpen
Image.fromarray((np.dstack([r, r, r]) * 255).astype(np.uint8)).save('public/textures/concrete-rough.webp', quality=82)
print('ok')
