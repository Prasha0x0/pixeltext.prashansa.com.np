"""Make a standalone calibration plot and a gallery with original crops."""
import base64
import html
import json
from pathlib import Path


def figures():
    buckets = json.loads(Path("results/calibration.json").read_text())
    chart = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 650 395" role="img"><title>Word confidence and observed accuracy</title><desc>Tesseract word predictions with one language selected and both optional filters off. Circles show English photo crops. Squares show synthetic Nepali lines. Circles sit just left of each confidence range midpoint and squares just right. Empty bins have no mark. The diagonal represents perfect calibration.</desc><rect width="650" height="395" fill="#faf6ec"/><g fill="#30291e" font-family="sans-serif" font-size="15">']
    for tick in range(0,101,20):
        x,y = 80+tick*5,305-tick*2.45
        chart.append(f'<path d="M80 {y}H580" stroke="#ded8cc"/><text x="68" y="{y+5}" text-anchor="end">{tick}%</text><text x="{x}" y="330" text-anchor="middle">{tick}</text>')
    chart.append('<path d="M80 305L580 60" stroke="#7a736a" stroke-dasharray="5 5"/><text x="40" y="30">Observed accuracy</text><text x="330" y="368" text-anchor="middle">Reported confidence ranges (marks offset from midpoints)</text>')
    for corpus,rows in buckets.items():
        for r in rows:
            if not r["total"]:
                continue
            x,y = 80+(r["low"]+5)*5,305-r["accuracy"]*245
            label = f'<title>{corpus}, {r["low"]} to {r["high"]}: {r["correct"]} of {r["total"]} correct</title>'
            chart.append(f'<circle cx="{x-3}" cy="{y}" r="6" fill="#25665e">{label}</circle>' if corpus=="english"
                         else f'<rect x="{x-2}" y="{y-5}" width="10" height="10" fill="#97530d">{label}</rect>')
    chart.append('<circle cx="268" cy="26" r="6" fill="#25665e"/><text x="280" y="31">English crops</text><rect x="405" y="20" width="11" height="11" fill="#97530d"/><text x="425" y="31">Synthetic Nepali</text></g></svg>')
    Path("figures/calibration.svg").write_text("\n".join(chart)+"\n")
    table = ["# Word confidence and observed accuracy", "",
             "![Confidence against observed word accuracy](calibration.svg)", "",
             "The chart uses Tesseract word predictions with one language selected and both optional filters off. Circles sit just left of each confidence range midpoint and squares just right.", "",
             "Each cell counts exact matches among the predicted words in that confidence bin. The upper edge belongs to the next bin, except for the final bin, which includes 100.", "",
             "| Confidence | English photo crops | Synthetic Nepali lines |","|---|---:|---:|"]
    for english, nepali in zip(buckets["english"], buckets["nepali"]):
        cells = [f'{r["correct"]} / {r["total"]}' if r["total"] else "No predictions" for r in [english, nepali]]
        table.append(f'| {english["low"]} to {english["high"]} | '+ " | ".join(cells)+" |")
    Path("figures/calibration.md").write_text("\n".join(table)+"\n")
    gallery = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 920 1110" role="img"><title>Ten recognition errors</title><desc>Five English photo crops followed by five synthetic Nepali lines. Each picture is paired with its reference and its reading.</desc><rect width="920" height="1110" fill="#faf6ec"/><g fill="#30291e" font-family="sans-serif" font-size="17">']
    for i,r in enumerate(json.loads(Path("results/errors.json").read_text())):
        encoded = base64.b64encode(Path(r["path"]).read_bytes()).decode()
        y = 10+i*110
        gallery.append(f'<image x="10" y="{y}" width="390" height="94" href="data:image/png;base64,{encoded}"/><text x="420" y="{y+35}">Reference · {html.escape(r["reference"])}</text><text x="420" y="{y+65}">Reading · {html.escape(r["recognized"] or "(empty)")}</text>')
    Path("figures/errors.svg").write_text("\n".join(gallery)+"</g></svg>\n")


if __name__ == "__main__":
    figures()
