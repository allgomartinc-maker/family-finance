# Compresses the rendered images. Run after render.cjs.
from PIL import Image;import pathlib
R=pathlib.Path(__file__).resolve().parent.parent
for d in("site/img","social"):
    for f in (R/d).rglob("*.png"): Image.open(f).convert("RGB").quantize(128,dither=0).save(f,optimize=True)
