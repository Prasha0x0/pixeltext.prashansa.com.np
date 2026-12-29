"""Record model identities and corpus definitions beside the readings."""
import gzip
import hashlib
import json
from pathlib import Path

def record():
    models = {}
    for model, directory in [("best_int", Path("site/public/ocr/lang")), ("fast", Path(".work/fast"))]:
        models[model] = {}
        for code in ["eng","nep"]:
            data = gzip.decompress((directory/f"{code}.traineddata.gz").read_bytes())
            models[model][code] = dict(uncompressed_bytes=len(data),sha256=hashlib.sha256(data).hexdigest())
    packages = json.loads(Path("site/package-lock.json").read_text())["packages"]
    corpora = {
        "english":dict(label="English photo word crops", synthetic=False, psm="8",
                       selection="One labelled word from a fixed English vocabulary per CC BY photo."),
        "nepali":dict(label="Synthetic Nepali lines", synthetic=True, psm="7",
                      selection="Original templates with three fonts, three sizes and four rendering conditions."),
    }
    for code,corpus in corpora.items():
        corpus["pictures"] = len(json.loads(Path(f"data/{code}/manifest.json").read_text()))
    protocol = dict(corpora=corpora, models=models, tesseract_js=packages["node_modules/tesseract.js"]["version"],
                    tesseract_core=packages["node_modules/tesseract.js-core"]["version"],easyocr="1.7.2",
                    bootstrap=dict(seed=610,resamples=2000,unit="picture",interval="95% percentile"),
                    normalization="Use NFC, collapse whitespace and preserve case. Replace danda and double danda with spaces for Nepali.",
                    demo=dict(path="data/demo/menu.png",reference="data/demo/menu.txt",reading="results/menu.json",
                              box_coordinates="Original image pixels, left top right bottom",psm="6",
                              excluded_from_benchmark=True))
    Path("results/protocol.json").write_text(json.dumps(protocol,indent=2)+"\n")

if __name__ == "__main__":
    record()
