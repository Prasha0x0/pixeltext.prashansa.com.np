# Word confidence and observed accuracy

![Confidence against observed word accuracy](calibration.svg)

The chart uses Tesseract word predictions with one language selected and both optional filters off. Circles sit just left of each confidence range midpoint and squares just right.

Each cell counts exact matches among the predicted words in that confidence bin. The upper edge belongs to the next bin, except for the final bin, which includes 100.

| Confidence | English photo crops | Synthetic Nepali lines |
|---|---:|---:|
| 0 to 10 | 0 / 2 | 1 / 2 |
| 10 to 20 | 0 / 3 | 2 / 4 |
| 20 to 30 | 1 / 2 | 7 / 8 |
| 30 to 40 | 0 / 8 | 4 / 5 |
| 40 to 50 | 0 / 5 | 10 / 11 |
| 50 to 60 | 1 / 4 | 9 / 11 |
| 60 to 70 | 3 / 6 | 20 / 23 |
| 70 to 80 | 0 / 5 | 30 / 31 |
| 80 to 90 | 4 / 5 | 61 / 63 |
| 90 to 100 | 22 / 22 | 841 / 842 |
