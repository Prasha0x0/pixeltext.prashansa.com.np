"""Build a deterministic sample of printed word crops from openly licensed photos."""
import csv
import hashlib
import io
import json
import math
import re
from pathlib import Path
from urllib.request import urlopen, urlretrieve

from PIL import Image

CACHE = Path(".work")
OUT = Path("data/english")
META = "https://storage.googleapis.com/openimages/2018_04/train/train-images-boxable-with-rotation.csv"
LABELS = "https://dl.fbaipublicfiles.com/textvqa/data/textocr/TextOCR_0.1_val.json"


# A fixed vocabulary limits this English subset to familiar words. Selection
# uses reference annotations alone, before recognition.
VOCABULARY = set("""
the and for with from this that these those your our their has have will can
only please thank welcome open closed stop north south east west street road
avenue place park city school station train bus taxi bike car hotel house room
shop store market sale price food water milk coffee tea bread sugar fresh
small large new old blue green white black red gold light dark one two three
four five first last home book day time year free public service services
information centre center national international university library museum
music school team sport sports world state states united made more play
""".split())


def build():
    CACHE.mkdir(exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    for name, url in [("photos.csv", META), ("textocr.json", LABELS)]:
        if not (CACHE / name).exists():
            urlretrieve(url, CACHE / name)
    annotations = json.loads((CACHE / "textocr.json").read_text())
    images = annotations["imgs"]
    with (CACHE / "photos.csv").open() as stream:
        credits = {r["ImageID"]: r for r in csv.DictReader(stream)
                   if r["ImageID"] in images and r["License"].rstrip("/") == "https://creativecommons.org/licenses/by/2.0"}
    rows = []
    for key in sorted(credits):
        meta = images[key]
        credit = credits[key]
        candidates = [annotations["anns"][a] for a in annotations["imgToAnns"][key]]
        words = [w for w in candidates if re.fullmatch("[A-Za-z]{3,18}", w["utf8_string"])
                 and w["utf8_string"].lower() in VOCABULARY and w["bbox"][3] >= 16 and w["bbox"][2] > w["bbox"][3]]
        if not words or not credit["Author"] or "@" in credit["Author"]:
            continue
        word = max(words, key=lambda w: w["area"])
        url = f"https://open-images-dataset.s3.amazonaws.com/train/{key}.jpg"
        with urlopen(url, timeout=60) as response:
            image = Image.open(io.BytesIO(response.read())).convert("RGB")
        sx, sy = image.width / meta["width"], image.height / meta["height"]
        if abs(sx / sy - 1) > 0.015:
            continue
        x, y, w, h = word["bbox"]
        bounds = [max(0, math.floor((x-2)*sx)), max(0, math.floor((y-2)*sy)),
                  min(image.width, math.ceil((x+w+2)*sx)), min(image.height, math.ceil((y+h+2)*sy))]
        if not rows:
            demo = Path("data/demo/photo.jpg")
            demo.parent.mkdir(parents=True, exist_ok=True)
            image.save(demo, quality=92)
        path = OUT / (key + ".png")
        image.crop(bounds).save(path)
        rows.append(dict(id=key, path=str(path), text=word["utf8_string"], annotation=word["id"],
                         bounds=bounds, author=credit["Author"], source=credit["OriginalLandingURL"],
                         license=credit["License"], sha256=hashlib.sha256(path.read_bytes()).hexdigest(), title=credit["Title"]))
        if len(rows) == 60:
            break
    assert len(rows) == 60, len(rows)
    (OUT / "manifest.json").write_text(json.dumps(rows, ensure_ascii=False, indent=2)+"\n")


if __name__ == "__main__":
    build()
