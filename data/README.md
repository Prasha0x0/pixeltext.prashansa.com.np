# Pictures and reference text

The English word crops use the TextOCR v0.1 validation annotations (Singh et al., CC BY 4.0). The photos are from Open Images and have individual CC BY 2.0 credits. Each row of english/manifest.json identifies the photographer, original photo link, licence, crop in source pixels, annotation ID and SHA-256 of the resulting PNG. These are rectangular crops with a small margin. I used a fixed English vocabulary and took one labelled word per photo in image ID order. The selection favours familiar words large enough to crop.

[TextOCR](https://textvqa.org/textocr/dataset/) · [Open Images](https://storage.googleapis.com/openimages/web/download.html) · [Annotation licence](https://creativecommons.org/licenses/by/4.0/)

The synthetic Nepali sentences are original combinations of times, places and everyday activities. The generator renders each sentence once. The manifest records its font, size, rendering condition and SHA-256. Real photos introduce shadows, perspective and background text. I expect them to be harder than these synthetic lines.

The fictional tea menu and its reference text are original. The original material and scripts use the repository MIT licence. Noto Sans Devanagari, Noto Serif Devanagari and Tiro Devanagari Marathi use the SIL Open Font License. The font notices are in fonts/. Data prepared on 2026-12-29.

The full photo in demo/photo.jpg is “Red Corner I” by Eden, Janine and Jim. It has been re-encoded as JPEG. The first row of the English manifest identifies its word crop. The text at the foot of the tea menu has deliberate mild blur. I chose this sample to make a real recognition mistake visible. Its score is excluded from the benchmark.

[Original photo](https://www.flickr.com/photos/edenpictures/7596497030) · [Photo licence](https://creativecommons.org/licenses/by/2.0/) · [Noto fonts](https://github.com/notofonts/noto-fonts) · [Tiro font](https://github.com/google/fonts/tree/main/ofl/tirodevanagarimarathi)

I drew the tea shoot and set the bilingual text for the tea card in Tiro Devanagari Marathi. The sample uses the MIT licence. Rebuild it with `uv run python benchmark/tea_card.py`. Its digest is in checksums.json.
