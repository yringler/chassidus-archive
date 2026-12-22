"""Make the credentials of a bulk run (docs/run-from-cloud.md). Runs on the owner's computer only.

    python transcripts/scripts/vast/bundle.py --clipboard          # ready to paste into the cloud environment's variables
    python transcripts/scripts/vast/bundle.py --out FILE           # or into a file outside the repository

It reads the Vast key (~/vast.env) and the long-lived R2 key (~/r2.env) and writes neither the R2 key nor anything that can be
turned back into it. What comes out can, until it expires (--days, 6 unless said otherwise):

  - rent and destroy instances with the Vast account's credit (the Vast key itself is in it, unless --without-vast-key);
  - read, list and add files under transcripts/ in the bucket: not the audio, not anything else, and no deleting;
  - delete the run's own scratch folder;
  - give each rented instance the right to one folder of its own.

To end it early: delete the line from the cloud environment, and make new keys at Vast and Cloudflare. Nothing is printed but the expiry.
"""
import argparse
import base64
import json
import os
import secrets
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.dirname(HERE)]
import api  # noqa: E402
import backup as B  # noqa: E402
import r2temp  # noqa: E402


def env(path):
    out = {}
    with open(os.path.expanduser(path), encoding="utf-8-sig") as f:
        for line in f:
            k, eq, v = line.strip().partition("=")
            if eq and not k.startswith("#"):
                out[k.strip()] = v.strip().strip("'\"")
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--clipboard", action="store_true", help="put it on the Windows clipboard")
    ap.add_argument("--out", help="write it to this file, outside the repository")
    ap.add_argument("--days", type=float, default=6)
    ap.add_argument("--slots", type=int, default=120, help="how many instances may be rented in all")
    ap.add_argument("--r2-env", default="~/r2.env")
    ap.add_argument("--without-vast-key", action="store_true",
                    help="leave the Vast key out: the cloud environment has it as a network secret for console.vast.ai")
    a = ap.parse_args(argv)
    if not a.clipboard and not a.out:
        ap.error("--clipboard or --out FILE")
    if not 0 < a.days <= 10 or not 0 < a.slots <= 999:
        ap.error("--days up to 10, --slots up to 999")
    e = env(a.r2_env)
    b = r2temp.make(e["R2_ENDPOINT"], e["AWS_ACCESS_KEY_ID"], e["AWS_SECRET_ACCESS_KEY"], api._key(), time.time(), a.days, a.slots,
                    secrets.token_hex(2))
    if a.without_vast_key:
        b["vast"] = ""
    text = base64.b64encode(json.dumps(b, separators=(",", ":")).encode()).decode()      # one word: pastes anywhere
    if a.out:
        p = os.path.abspath(os.path.expanduser(a.out))
        if B.repo_root() and B.inside(p, B.repo_root()):
            raise SystemExit("not inside the repository, please")
        with open(os.open(p, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f:
            f.write(text)
        print("written to", p, "- delete the file when it is no longer needed")
    if a.clipboard:
        subprocess.run(["clip"], input=("TRANSCRIPTS_RUN=" + text).encode("ascii"), check=True)
        print("on the clipboard, one line that begins with TRANSCRIPTS_RUN= : paste it into the cloud environment's Environment "
              "variables, then copy something else")
    print("good until", time.strftime("%Y-%m-%d %H:%M UTC", time.gmtime(b["exp"])), f"for {len(b['slots'])} instances")


if __name__ == "__main__":
    main()
