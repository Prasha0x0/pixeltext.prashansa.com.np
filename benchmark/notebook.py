"""Build a portable notebook with the baseline readings embedded."""
import json
from pathlib import Path

def build():
    rows = json.loads(Path("results/tesseract.json").read_text())
    reference = {r["id"]:r["text"] for corpus in ["english","nepali"] for r in
                 json.loads(Path(f"data/{corpus}/manifest.json").read_text())}
    pairs = [[r["corpus"], r["id"], reference[r["id"]], r["text"]] for r in rows
             if r["model"]=="best_int" and not r["settings"]["enhance"] and not r["settings"]["enlarge"]
             and "+" not in r["settings"]["lang"]]
    cells = []
    def cell(kind,text):
        entry = dict(cell_type=kind,metadata={},source=text.splitlines(keepends=True),id=f"cell-{len(cells)+1}")
        if kind=="code":
            entry.update(execution_count=None,outputs=[])
        cells.append(entry)
    cell("markdown","# Read the readings\nI compare the original words with the browser’s output. The photo crops and synthetic Nepali lines have different layouts. Their scores cannot tell us which language is easier.\n\nRun all cells in order. The reference and reading pairs come from the two data manifests and the baseline rows in results/tesseract.json. Everything runs offline in standard Python.")
    cell("code","pairs = "+json.dumps(pairs,ensure_ascii=False,indent=1))
    cell("markdown","## Count inserted, missing and changed characters\nI use NFC text, collapse whitespace and remove danda punctuation from the synthetic Nepali lines. Letter case still counts. Edit distance counts the fewest insertions, deletions and substitutions needed to turn one sequence into the other.")
    cell("code",'''import unicodedata
from statistics import mean, median
from random import Random

def normalize(text, corpus):
    text = unicodedata.normalize("NFC", text)
    if corpus == "nepali":
        text = text.replace("।", " ").replace("॥", " ")
    return " ".join(text.split())

def edits(a, b):
    previous = list(range(len(b) + 1))
    for i, left in enumerate(a, 1):
        current = [i]
        for j, right in enumerate(b, 1):
            current.append(min(current[j - 1] + 1, previous[j] + 1,
                               previous[j - 1] + (left != right)))
        previous = current
    return previous[-1]

def rate(ref, read):
    return edits(ref, read) / len(ref)
''')
    cell("code",'''for corpus in ("english", "nepali"):
    pairs_here = [(normalize(a, c), normalize(b, c)) for c, _, a, b in pairs if c == corpus]
    for name, errors in [
        ("character", [rate(a, b) for a, b in pairs_here]),
        ("word", [rate(a.split(), b.split()) for a, b in pairs_here]),
    ]:
        rng = Random(610)
        means = sorted(mean(rng.choices(errors, k=len(errors))) for _ in range(2000))
        print(f"{corpus} {name}: mean {mean(errors):.2%}, median {median(errors):.2%}, "
              f"95% interval for the mean [{means[49]:.2%}, {means[1949]:.2%}]")
''')
    cell("markdown","## Inspect a difference\nChange the corpus or the row index below to compare another reference and reading. A missing word counts even when the reader returned an empty string.")
    cell("code",'''corpus = "nepali"
different = [row for row in pairs if row[0] == corpus and normalize(row[2], corpus) != normalize(row[3], corpus)]
_, picture, reference, reading = different[0]
print(picture, reference, reading, sep="\\n")''')
    nb=dict(nbformat=4,nbformat_minor=5,metadata={"kernelspec":{"display_name":"Python 3","language":"python","name":"python3"}},cells=cells)
    Path("notebooks/pixeltext.ipynb").write_text(json.dumps(nb,ensure_ascii=False,indent=1)+"\n")

if __name__ == "__main__":
    build()
