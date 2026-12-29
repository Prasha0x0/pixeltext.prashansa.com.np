import hashlib
import json
from pathlib import Path
import runpy

score = runpy.run_path("benchmark/score.py")
def load(path):
    return json.loads(Path(path).read_text())


def test_errors_and_alignment():
    assert score["rates"]("café now","cafe\u0301   now","english") == (0,0)
    assert score["rates"]("चिया। दूध॥","चिया दूध","nepali") == (0,0)
    assert score["rates"]("a b","a x b","english") == (2/3,0.5)
    assert score["matches"]("red tea",[{"text":w,"confidence":80} for w in ["red","milk","tea"]],"english") == [(80,True),(80,False),(80,True)]


def test_inputs_and_coverage():
    expected = {}
    for corpus,count in [("english",60),("nepali",200)]:
        rows = load(f"data/{corpus}/manifest.json")
        assert len(rows) == len({r["id"] for r in rows}) == count
        expected[corpus] = {r["id"] for r in rows}
        for row in rows:
            assert hashlib.sha256(Path(row["path"]).read_bytes()).hexdigest() == row["sha256"]
    for file,variants in [("tesseract",{"english":5,"nepali":6}),("easyocr",{"english":1,"nepali":1})]:
        rows = load("results/"+file+".json")
        for corpus,sets in variants.items():
            subset = [r for r in rows if r["corpus"]==corpus]
            assert {r["id"] for r in subset} == expected[corpus]
            assert len(subset)==sets*len(expected[corpus])
            assert all(r["ms"] >= 0 for r in subset)


def test_export_and_counts():
    results = list(Path("results").glob("*.json"))
    assert {p.name for p in results} == {p.name for p in Path("site/src/data").glob("*.json")}
    for p in results:
        assert p.read_bytes()==(Path("site/src/data")/p.name).read_bytes()
    assert len(load("results/errors.json")) == 10
    assert len(load("results/summary.json")) == 13
    for bins in load("results/calibration.json").values():
        assert sum(b["total"] for b in bins)>0
        for b in bins:
            assert 0<=b["correct"]<=b["total"]


def test_page_coordinates_and_packs():
    demo = load("results/menu.json")
    assert "चिया" in demo["text"] and "tea" in demo["text"]
    for w in demo["words"]:
        x,y,r,b = w["box"]
        assert 0<=x<r<=demo["width"] and 0<=y<b<=demo["height"]
    packs = load("results/models.json")
    assert len(packs)==16 and all(r["bytes"]<25*1024**2 for r in packs.values())



def test_readme_table_and_claims():
    summary = load("results/summary.json")
    readme = Path("README.md").read_text()
    for row in summary:
        if row["enhance"] or row["enlarge"] or row["model"]=="fast" or "+" in row["lang"]:
            continue
        values = [row[m][s] for m in ["cer","wer"] for s in ["mean","median"]]
        suffix = f'| {row["pictures"]} | '+ " | ".join(f"{v:.2%}" for v in values)+" |"
        assert suffix in readme
    for bins in load("results/calibration.json").values():
        top = bins[-1]
        assert f'{top["correct"]} of {top["total"]}' in readme
    for row in summary:
        if row["corpus"]=="nepali" and row["model"]=="best_int" and not row["enhance"] and not row["enlarge"]:
            assert f'{row["wer"]["mean"]:.1%}' in readme


def test_notebook_and_auxiliary_data():
    scope = {}
    for cell in load("notebooks/pixeltext.ipynb")["cells"]:
        if cell["cell_type"]=="code":
            exec(compile("".join(cell["source"]),"<notebook>","exec"),scope)
    for path, sha in load("data/checksums.json").items():
        assert hashlib.sha256(Path(path).read_bytes()).hexdigest()==sha
