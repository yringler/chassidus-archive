"""Run the Kaggle CLI with the API token loaded from a file outside the repository.

The token file (default ~/kaggle.env, or $KAGGLE_ENV_FILE) holds one line KAGGLE_API_TOKEN=... Where the environment
already has KAGGLE_API_TOKEN (a cloud session), no file is needed.
It is read into this process's environment only: never printed, logged, passed on a command
line or written anywhere.

    python -P transcripts/scripts/kg.py kernels list --mine
"""
import os
import sys
from pathlib import Path


def load_token():
    if os.environ.get("KAGGLE_API_TOKEN"):
        return
    p = Path(os.environ.get("KAGGLE_ENV_FILE", Path.home() / "kaggle.env"))
    for line in p.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            os.environ[k.strip()] = v.strip()


def cli(args):
    """Run one kaggle CLI command in this process; returns its exit code."""
    load_token()
    from kaggle.cli import main
    old = sys.argv
    sys.argv = ["kaggle"] + list(args)
    try:
        return main() or 0
    except SystemExit as e:
        return e.code or 0
    finally:
        sys.argv = old


if __name__ == "__main__":
    sys.exit(cli(sys.argv[1:]))
