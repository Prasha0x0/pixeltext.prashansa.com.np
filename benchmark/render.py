"""Render original Nepali practice sentences and a bilingual typeset menu."""
import hashlib
import json
import random
from itertools import product
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont, features

FONTS = sorted(Path("data/fonts").glob("*.ttf"))
PLACES = "घरमा बगैँचामा विद्यालयमा पसलमा बजारमा आँगनमा कोठामा गाउँमा सहरमा भान्सामा".split()
TIMES = ["आज", "हिजो", "बिहान", "साँझ", "दिउँसो"]
ACTIONS = ["मैले चिया पिएँ", "मैले पानी पिएँ", "मैले खाना खाएँ", "मैले गीत सुनेँ"]


def render():
    assert features.check("raqm") and len(FONTS) == 3
    rng = random.Random(610)
    sentences = [f"{time} {place} {action}।" for place, time, action in product(PLACES, TIMES, ACTIONS)]
    rng.shuffle(sentences)
    conditions = list(product(FONTS, (18, 27, 38), ("clean", "blurred", "rotated", "low contrast")))
    settings = (conditions * 6)[:len(sentences)]
    rng.shuffle(settings)
    rows = []
    for i, (text, (fontfile, size, condition)) in enumerate(zip(sentences, settings)):
        font = ImageFont.truetype(str(fontfile), size)
        image = Image.new("L", (int(font.getlength(text))+36, size*2+24), 252)
        ink = 185 if condition == "low contrast" else 30
        ImageDraw.Draw(image).text((16, 10), text, font=font, fill=ink)
        if condition == "blurred":
            image = image.filter(ImageFilter.GaussianBlur(1.3))
        if condition == "rotated":
            image = image.rotate(2, Image.Resampling.BICUBIC, expand=True, fillcolor=252)
        path = Path(f"data/nepali/line-{i:03}.png")
        image.save(path)
        rows.append(dict(id=path.stem, path=str(path), text=text, font=fontfile.stem, size=size,
                         condition=condition, sha256=hashlib.sha256(path.read_bytes()).hexdigest()))
    Path("data/nepali/manifest.json").write_text(json.dumps(rows, indent=2, ensure_ascii=False)+"\n")
    lines = ["चिया घर", "THE TEA ROOM", "दूध चिया", "Milk tea", "अदुवा चिया", "Ginger tea", "कालो चिया", "Black tea"]
    image = Image.new("RGB", (760, 960), "#f4ecd9")
    draw = ImageDraw.Draw(image)
    for i, line in enumerate(lines):
        size = 68 if i == 0 else 46 if i % 2 == 0 else 38
        font = ImageFont.truetype(str(FONTS[-1]), size)
        draw.text((80, 46+i*105), line, fill="#352a23", font=font)
    # A smaller line mixes scripts at the foot of the page.
    footer = "सुकमेलको सुगन्ध   Elaichi chai"
    strip = Image.new("RGB", (760, 90), "#f4ecd9")
    ImageDraw.Draw(strip).text((81, 15), footer, font=ImageFont.truetype(str(FONTS[-1]), 23), fill="#786d60")
    image.paste(strip.filter(ImageFilter.GaussianBlur(0.7)), (0, 870))
    lines.append(footer)
    image.save("data/demo/menu.png")
    Path("data/demo/menu.txt").write_text("\n".join(lines)+"\n")


if __name__ == "__main__":
    render()
