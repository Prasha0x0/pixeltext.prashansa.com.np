"""CPU recognition on the same prelocalized images as the browser."""
import json
import time
from pathlib import Path

import easyocr
import torch

def run():
    torch.set_num_threads(1)
    torch.set_num_interop_threads(1)
    rows = []
    for corpus, lang in [("english", "en"), ("nepali", "ne")]:
        reader = easyocr.Reader([lang], gpu=False, detector=False, verbose=False,
                                model_storage_directory=".work/models")
        for item in json.loads(Path(f"data/{corpus}/manifest.json").read_text()):
            start = time.perf_counter()
            lines = reader.recognize(item["path"], detail=0, reformat=True)
            rows.append(dict(id=item["id"], corpus=corpus, text=" ".join(lines),
                             ms=round((time.perf_counter()-start)*1000, 2)))
    Path("results/easyocr.json").write_text(json.dumps(rows, indent=2, ensure_ascii=False)+"\n")

if __name__ == "__main__":
    run()
