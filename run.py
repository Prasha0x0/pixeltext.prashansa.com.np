"""Build and serve PixelText on a local HTTP address."""
import os
import subprocess
from pathlib import Path

if __name__ == "__main__":
    site = Path(__file__).resolve().parent / "site"
    npm = "npm.cmd" if os.name == "nt" else "npm"
    for args in [["ci"], ["exec","--","playwright","install","chromium"], ["run","build"], ["start"]]:
        subprocess.run([npm,*args],cwd=site,check=True)
