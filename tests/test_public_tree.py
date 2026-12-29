import re
import subprocess
from pathlib import Path


def test_public_tree():
    names = subprocess.check_output(["git","ls-files","-z"]).decode().strip("\0").split("\0")
    hidden_names = ["AGE"+"NTS.md","CLA"+"UDE.md","HAND"+"OFF.md"]
    forbidden = [r"(?i)\bco-auth"+"ored-by:",r"(?i)\b(?:do"+"t[0-9]+|hu"+"b|le"+"ad|work"+"er names)\b",
                 r"/ho"+"me/(?:ag"+"ent|ub"+"untu)/",r"(?i)(?<![A-Za-z])[ce]:" + r"\\",
                 r"-----BEGIN " + r"[A-Z ]*PRIVATE KEY-----",r"gh"+"[opusr]_[A-Za-z0-9]{30,}",
                 r"sk" + r"-[A-Za-z0-9_-]{32,}",r"(?<![\w/])[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}"]
    for name in names:
        path = Path(name)
        assert not any(p in hidden_names or p.startswith((".ag"+"ent",".cla"+"ude",".e"+"nv")) for p in path.parts), name
        assert path.parts[0] != "sou"+"rce", name
        if path.suffix.lower() in {".png",".jpg",".ttf",".webp"} or name == "site/public/paper/pixeltext.pdf":
            continue
        content = path.read_text()
        for pattern in forbidden:
            if re.search(pattern,content):
                raise AssertionError(f"Restricted content in {name}")
