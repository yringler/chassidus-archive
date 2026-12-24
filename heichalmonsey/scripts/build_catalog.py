"""Raw captures + committed data -> data/ for heichalmonsey (rules: drive-sync/scripts/source_catalog.py)."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT.parent / "drive-sync" / "scripts"))
import source_catalog  # noqa: E402

if __name__ == "__main__":
    source_catalog.build(ROOT)
