"""Copy the recorded JSON evidence into the static site's data directory."""
from pathlib import Path
from shutil import copyfile

def export():
    target = Path("site/src/data")
    target.mkdir(parents=True, exist_ok=True)
    for source in sorted(Path("results").glob("*.json")):
        copyfile(source, target/source.name)

if __name__ == "__main__":
    export()
