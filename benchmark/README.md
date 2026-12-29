# Reproduce the measurements

From the repository root, install Node 26, npm and uv. The tracked pictures are sufficient. Fetching the full English source index is optional.

```sh
uv sync --locked --group benchmark
npm ci --prefix site
npm run benchmark:build --prefix site
(cd site && npx playwright-core install --with-deps chromium)
uv run --locked python benchmark/fast.py
(cd site && node scripts/benchmark.mjs)
OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 uv run --locked --group benchmark python benchmark/easy.py
uv run --locked python benchmark/score.py
uv run --locked python benchmark/figures.py
uv run --locked python benchmark/notebook.py
(cd site && npm run build && node tests/browser.mjs --record)
cp site/public/ocr/models.json results/models.json
uv run --locked python benchmark/protocol.py
uv run --locked python benchmark/export.py
```

To compare independent runs, save tesseract.json, easyocr.json and menu.json together. Run both readers again. Pass the saved directory to `uv run python benchmark/repeat.py` and repeat the export. Elapsed time varies. The check compares text, geometry, confidence, input IDs, model and settings.

The browser benchmark imports the app's Reader. It uses one worker and serial jobs. It requests word blocks, measures decode, canvas preprocessing and recognition together, and includes model setup in the first picture of each configuration. The site chooses a supported WebAssembly core. The comparison uses upstream tessdata_fast 4.1.0 and verifies its uncompressed SHA-256. The production packs are the 4.0.0_best_int files in the pinned language packages. The gzip sizes in results/models.json are the compressed language download sizes.

EasyOCR uses its CPU recognizer on each whole word crop or synthetic line. Its detector is disabled because every benchmark picture is already localized. Its per-picture time includes image decoding and recognition and excludes model initialization. Timing compares these particular runs. It is sensitive to machine load.

For each picture, character error rate divides the character edit distance by the reference length. Word error rate applies the same rule to whitespace tokens. Both allow insertions, deletions and substitutions. I count Unicode code points after NFC normalization and collapse whitespace. I replace both Nepali danda signs with spaces and keep case and other punctuation. The mean weights pictures equally. The intervals are percentile intervals from 2,000 bootstrap draws of pictures with replacement and seed 610. They describe this sample. Synthetic templates repeat vocabulary, so they provide limited evidence about other writing.

For calibration I align normalized word-block tokens to the reference by minimum edit distance. Exact aligned matches are correct, including case. Inserted and substituted predictions count as incorrect. Omitted words have no confidence score and contribute to WER. Bins are left-closed, and the final bin includes 100. The English crops and synthetic Nepali lines have separate curves. The error gallery takes the first five nonzero-CER baseline pictures by ID in each set.

Regenerate the synthetic inputs with `uv run python benchmark/render.py`. For the original CC BY photo crops, `uv run python benchmark/english.py` downloads the public annotation file and credit index, then takes one eligible word per photo in sorted ID order. It reads the per-photo licence before saving a crop.
