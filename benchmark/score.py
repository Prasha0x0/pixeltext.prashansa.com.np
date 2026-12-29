"""Image-level error rates, bootstrap intervals and word-confidence calibration."""
from collections import defaultdict
import json
import random
import statistics
import unicodedata
from pathlib import Path

from rapidfuzz.distance import Levenshtein

ROOT = Path(__file__).resolve().parents[1]
RESULTS = ROOT / "results"


def normalize(text, corpus):
    text = unicodedata.normalize("NFC", text)
    if corpus == "nepali":
        text = text.replace("॥", " ").replace("।", " ")
    return " ".join(text.split())


def rates(reference, hypothesis, corpus):
    ref, hyp = [normalize(s, corpus) for s in (reference, hypothesis)]
    return (Levenshtein.distance(ref, hyp)/len(ref),
            Levenshtein.distance(ref.split(), hyp.split())/len(ref.split()))


def summarize(errors):
    rng = random.Random(610)
    means, medians = [], []
    for _ in range(2000):
        sample = rng.choices(errors, k=len(errors))
        means.append(statistics.mean(sample))
        medians.append(statistics.median(sample))

    def interval(values):
        values.sort()
        return [round(values[49], 6), round(values[1949], 6)]
    return dict(mean=round(statistics.mean(errors),6), median=round(statistics.median(errors),6),
                mean_ci95=interval(means), median_ci95=interval(medians))


def matches(reference, words, corpus):
    target = normalize(reference, corpus).split()
    tokens, indices = [], []
    for i, word in enumerate(words):
        value = normalize(word["text"], corpus)
        if value:
            tokens.append(value)
            indices.append(i)
    correct = set()
    for op, _, _, begin, end in Levenshtein.opcodes(target, tokens):
        if op == "equal":
            correct.update(range(begin,end))
    return [(words[i]["confidence"], j in correct) for j,i in enumerate(indices)]


def save(name, obj):
    (RESULTS / name).write_text(json.dumps(obj,ensure_ascii=False,indent=2)+"\n")


def score():
    references = {r["id"]:r for corpus in ["english","nepali"]
                  for r in json.loads((ROOT / f"data/{corpus}/manifest.json").read_text())}
    groups, calibration = defaultdict(list), defaultdict(lambda:[[0,0] for _ in range(10)])
    at_ninety = {c:[0,0] for c in ("english","nepali")}
    gallery = defaultdict(list)
    for name in ["easyocr","tesseract"]:
        for row in json.loads((RESULTS / (name+".json")).read_text()):
            corpus = row["corpus"]
            item = references[row["id"]]
            s = row.get("settings",{})
            key = (name, corpus, row.get("model","recognizer"), s.get("lang",corpus),
                   s.get("enhance",False),s.get("enlarge",False))
            cer, wer = rates(item["text"],row["text"],corpus)
            groups[key].append((cer,wer,row["ms"]))
            if (name=="tesseract" and key[2]=="best_int" and "+" not in key[3]
                    and not key[4] and not key[5]):
                for confidence, correct in matches(item["text"],row["words"],corpus):
                    if confidence == 90:
                        at_ninety[corpus][0] += int(correct)
                        at_ninety[corpus][1] += 1
                    bucket = calibration[corpus][min(9,max(0,int(confidence//10)))]
                    bucket[0] += int(correct)
                    bucket[1] += 1
                if cer:
                    gallery[corpus].append(dict(id=item["id"],path=item["path"],reference=item["text"],
                                                recognized=row["text"],cer=round(cer,6)))
    summary = []
    for (name,corpus,model,lang,enhance,enlarge),values in sorted(groups.items()):
        cer,wer,ms = zip(*values)
        summary.append(dict(engine=name,corpus=corpus,model=model,lang=lang,enhance=enhance,enlarge=enlarge,
                            pictures=len(values),cer=summarize(cer),wer=summarize(wer),
                            median_ms=statistics.median(ms),mean_ms=round(statistics.mean(ms),2)))
    save("summary.json",summary)
    save("calibration.json",{c:[dict(low=i*10,high=(i+1)*10,correct=k,total=n,
                                      accuracy=round(k/n,6) if n else None) for i,(k,n) in enumerate(bins)]
                             for c,bins in sorted(calibration.items())})
    save("confidence90.json",{c:dict(correct=k,total=n) for c,(k,n) in sorted(at_ninety.items())})
    save("errors.json",[r for corpus in ["english","nepali"] for r in
                        sorted(gallery[corpus],key=lambda r:r["id"])[:5]])


if __name__ == "__main__":
    score()
