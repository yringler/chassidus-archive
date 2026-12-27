"""Download the pinned npm package with the texts and unpack the books used here into raw/package/ (gitignored). See ../raw/README.md.

    python3 -I texts/scripts/fetch.py                     # the version in ../source.json
    python3 -I texts/scripts/fetch.py --version latest    # and pin it there (update.py does this)
    python3 -I texts/scripts/fetch.py --file FILE.tgz     # a package that was packed by hand

../source.json pins the version and npm's `integrity` of its file. A version whose file is not the pinned one is refused.
"""
import argparse
import base64
import hashlib
import io
import json
import os
import re
import shutil
import tarfile
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
SOURCE = os.path.normpath(os.path.join(HERE, "..", "source.json"))
OUT = os.path.normpath(os.path.join(HERE, "..", "raw", "package"))
BOOKS = ("tanya", "torah-or", "likutei-torah", "derech-mitzvosecha", "rambam", "nach", "rashi-nach", "derech-chaim")
REGISTRY = "https://registry.npmjs.org/"


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "chassidus-texts/1.0"}), timeout=90) as r:
        return r.read()


def integrity(data):
    return "sha512-" + base64.b64encode(hashlib.sha512(data).digest()).decode()


def module(source):
    """The JSON in a module of the package: `export default {…};`"""
    s = source.strip()
    assert s.startswith("export default ") and s.endswith(";"), s[:60]
    return json.loads(s[len("export default "):-1])


def contents(source):
    """The table of contents in a book's module: the first argument of `defineBook(…)`."""
    at = source.index("defineBook({") + len("defineBook(")
    return json.JSONDecoder().raw_decode(source[at:])[0]


def unpack(data, version):
    files = {}
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as t:
        for m in t:
            if m.isfile() and re.fullmatch(r"package/(package\.json|dist/[a-z-]+\.js|dist/books/[a-z-]+/[a-z0-9-]+\.js)", m.name):
                files[m.name[8:]] = t.extractfile(m).read().decode("utf-8")
    is_version = json.loads(files["package.json"])["version"]
    assert version in (None, is_version), (version, is_version)
    missing = [b for b in BOOKS if f"dist/{b}.js" not in files]
    assert not missing, f"{is_version} has no {missing}: a placeholder? (npm keeps a staged version back until its owner approves it)"
    shutil.rmtree(OUT, ignore_errors=True)
    for b in BOOKS:
        os.makedirs(os.path.join(OUT, b))
        index = contents(files[f"dist/{b}.js"])
        for name, value in [("index", index)] + [(p["id"], module(files[f"dist/books/{b}/{p['id']}.js"])) for p in index["parts"]]:
            with open(os.path.join(OUT, b, name + ".json"), "w", encoding="utf-8") as f:
                json.dump(value, f, ensure_ascii=False)
    with open(os.path.join(OUT, "version"), "w", encoding="utf-8") as f:
        f.write(is_version)
    return is_version


def pinned():
    with open(SOURCE, encoding="utf-8") as f:
        return json.load(f)


def pin(version, sri):
    name = pinned()["package"]
    with open(SOURCE, "w", encoding="utf-8", newline="\n") as f:
        json.dump({"package": name, "version": version, "integrity": sri}, f, indent=1)
        f.write("\n")


def published(version):
    """The number of a version or tag, such as "latest"."""
    return json.loads(get(f"{REGISTRY}{pinned()['package']}/{version}"))["version"]


def fetch(version=None, file=None):
    """-> the version now in raw/package/. `version`: None for the pinned one, else that one (or a tag), which is then pinned."""
    if file:
        with open(file, "rb") as f:
            return unpack(f.read(), None)
    want = pinned()
    d = json.loads(get(f"{REGISTRY}{want['package']}/{version or want['version']}"))
    data = get(d["dist"]["tarball"])
    got = integrity(data)
    assert got == d["dist"]["integrity"], "the file is not the one npm describes"
    if version is None and want["integrity"]:
        assert got == want["integrity"], f"{want['version']} on npm is not the file that was pinned"
    unpack(data, d["version"])
    if (d["version"], got) != (want["version"], want["integrity"]):
        pin(d["version"], got)
    return d["version"]


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--version")
    ap.add_argument("--file")
    a = ap.parse_args()
    print(fetch(a.version, a.file))
