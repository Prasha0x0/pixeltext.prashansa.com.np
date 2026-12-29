"""Compare two independent runs, allowing only elapsed timings to change."""
import hashlib
import json
import sys
from pathlib import Path

def signature(path):
    rows = json.loads(path.read_text())
    for r in rows:
        del r["ms"]
    stable = json.dumps(rows,sort_keys=True,ensure_ascii=False).encode()
    return {"readings":len(rows),"sha256":hashlib.sha256(stable).hexdigest()}

if __name__ == "__main__":
    previous = Path(sys.argv[1])
    report = {}
    for engine in ["tesseract","easyocr"]:
        left = signature(previous / (engine+".json"))
        right = signature(Path("results") / (engine+".json"))
        if left!=right:
            raise ValueError(engine+" recognition changed")
        report[engine] = right
    if (previous/"menu.json").read_bytes()!=Path("results/menu.json").read_bytes():
        raise ValueError("Menu reading changed")
    Path("results/repeat.json").write_text(json.dumps(report,indent=2)+"\n")
