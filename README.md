![The beam lifts words from the bilingual tea menu](figures/social.png)

# PixelText

[Live site](https://pixeltext.prashansa.com.np) · [WIA](https://wia.prashansa.com.np) · [Portfolio](https://prashansa.com.np)

PixelText extracts text from pictures in your browser. On the synthetic Nepali lines, selecting Nepali alone gave a mean word error rate of **1.5%**. Selecting Nepali and English together raised it to **5.0%**. The bilingual setting is useful when both scripts are on the page. [Measured settings](results/summary.json)

## Try a picture

With uv, Python and Node 26 available, run these commands.

```sh
git clone https://github.com/Prasha0x0/pixeltext.prashansa.com.np.git
cd pixeltext.prashansa.com.np
uv run --locked python run.py
```

Open the local address printed in the terminal. Drop a picture, paste one, use the camera input or choose a sample. Pictures wait in order. Selecting another thumbnail shows its own reading. A change of language or layout applies to the next submission. Use **Read again** to apply it to an existing picture. Removing a picture discards its pending result.

Word boxes use coordinates in the original picture even when the reader enlarges it. A dashed amber border marks a lower-confidence word. Text is available for copying and downloading as soon as the reading finishes. The language picker shows the compressed size before reading. The engine, its WebAssembly core and the selected language files load from the same address as the page. The browser test records the requests during a cold English reading. [Request log](results/requests.json)

## What the pictures showed

The benchmark scores individual labelled words from photographs and synthetic Nepali lines as separate sets. Character error rate (CER) counts edits per reference character. Word error rate (WER) counts edits per reference word. A single wrong letter can make a whole word count as wrong.

| Reader and input | Pictures | Mean CER | Median CER | Mean WER | Median WER |
|---|---:|---:|---:|---:|---:|
| Tesseract, English photo crops | 60 | 30.69% | 16.67% | 53.33% | 100.00% |
| EasyOCR, English photo crops | 60 | 37.01% | 20.00% | 56.67% | 100.00% |
| Tesseract, synthetic Nepali | 200 | 0.49% | 0.00% | 1.50% | 0.00% |
| EasyOCR, synthetic Nepali | 200 | 9.39% | 7.69% | 40.30% | 40.00% |

These are single-language readings with the optional filters off. The source file includes bootstrap intervals for each mean and median. The English sample has cropped words from different photos. The synthetic Nepali lines repeat everyday vocabulary in three fonts. The Nepali results cover synthetic lines only. These two samples cannot rank languages by difficulty. [Full measurements](results/summary.json) · [Picture credits](data/README.md)

On the English crops, enhancement reduced mean CER slightly. Enlargement helped more words match completely, although mean CER rose slightly. On the synthetic Nepali lines, using both filters together increased both error rates. Both filters are off by default. [Settings and timings](results/summary.json)

The lab uses the packaged **best_int** files for every language. This keeps the model family fixed when comparing filter and language settings, and lets the settings benchmark use the same files as the lab. With both filters off, best_int had lower mean character error on the English crops. Fast had lower mean word error on those crops and lower mean character and word error on the synthetic Nepali lines. Fast also had lower median time per picture on both sets (14 vs 19.5 ms on the English crops and 33 vs 51 ms on the synthetic Nepali lines). The comparison covers English and synthetic Nepali. The files load on demand. [Model sizes and digests](results/models.json) · [Fast and best_int comparison](results/summary.json)

## How sure is a word?

![Calibration by reported word confidence](figures/calibration.svg)

The chart and exact-score counts use Tesseract word predictions with one language selected and both optional filters off. At exactly 90 confidence, all 15 scored synthetic Nepali words matched. No scored English word received that exact score. [Exact-score counts](results/confidence90.json)

In the highest confidence bin, 22 of 22 English predictions and 841 of 842 synthetic Nepali predictions matched their references. The English bin contains too few words to promise that score on another picture. A word that the reader misses gets no confidence score. It still counts toward WER. [Calibration table](figures/calibration.md) · [Ten errors with their references](figures/errors.svg)

## Reproduce a reading

`uv run --locked pytest -q` checks the evidence and its site export. The notebook recomputes the baseline errors directly from its embedded references and readings. The browser and CPU benchmark recipes include per-picture times and the settings used for each run. [Notebook](notebooks/pixeltext.ipynb) · [Open in Colab](https://colab.research.google.com/github/Prasha0x0/pixeltext.prashansa.com.np/blob/main/notebooks/pixeltext.ipynb) · [Measurement method](benchmark/README.md)

The reusable lab starts at `mountLab(element)` in `site/src/lab/mount.ts`. It returns an asynchronous cleanup function. The static site serves its own reader, WebAssembly core and language files. The menu's reference text, picture and word-level output are available for replay. Its softly blurred footer includes real recognition errors. [Menu reference](data/demo/menu.txt) · [Menu reading and boxes](results/menu.json)

From `site/`, `npm run verify` builds the static pages and paper PDF, checks types, runs the fast tests and checks local links. `node tests/browser.mjs` reads real pictures under the built security headers. `npm run stills` captures the chapters from the live scene. The frame measurement times a full-film sample on software graphics. [Recorded frame times](results/film.json)

The build dependency audit has open findings in the Astro and SVGO dependency chain.

Code and original material use the MIT licence. External photos, labels and fonts have their own licences. [Licence](LICENSE) · [Citation](CITATION.cff) · [Data sources](data/README.md)
