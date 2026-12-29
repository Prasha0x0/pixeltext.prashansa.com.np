"""Fetch the comparison models. The production packs come from npm."""
import gzip
import hashlib
from pathlib import Path
from urllib.request import urlopen

DIGESTS = {"eng":"7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2",
           "nep":"280ba9450b4f21afbf5985e0de87857b75a972577c50ef0603c141ddde4f1cb8"}

if __name__ == "__main__":
    directory = Path(".work/fast")
    directory.mkdir(parents=True,exist_ok=True)
    for lang, digest in DIGESTS.items():
        url = f"https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/4.1.0/{lang}.traineddata"
        with urlopen(url,timeout=90) as response:
            model = response.read()
        if hashlib.sha256(model).hexdigest() != digest:
            raise ValueError(f"Unexpected model digest for {lang}")
        (directory/f"{lang}.traineddata.gz").write_bytes(gzip.compress(model,mtime=0))
