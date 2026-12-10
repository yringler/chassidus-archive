"""Regression tests for scripts/normalize_audio.py: WAV header repairs, not-audio verdicts, killed decoders,
and decoder children that survive a terminal Ctrl-C.

Run: python3 drive-sync/tests/test_audio.py   (exit status = number of failed checks)
Needs ffmpeg/ffprobe on PATH. All audio is synthesized at test time into a temporary directory.
"""
import hashlib, importlib.util, os, signal, struct, subprocess, sys, tempfile, time
from pathlib import Path

NEW = Path(__file__).resolve().parents[1] / "scripts" / "normalize_audio.py"


def load(path, name):
    spec = importlib.util.spec_from_file_location(name, path)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


new = load(NEW, "normalize_audio")
TAGS = {"title": "שיעור א", "artist": "Rabbi X", "album": "אלבום", "track": "3", "language": "yi", "comment": "c"}
SECONDS = 60


def ff(*a):
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", *a], check=True)


def make(A: Path):
    """Synthetic fixtures. normal.wav: 60 s mono 16-bit 44.1 kHz, a sine plus noise with a slowly varying level."""
    src = ("sine=f=220:d={d},volume=0.3[a];anoisesrc=d={d}:a=0.02:seed=1[n];"
           "[a][n]amix=2,volume='0.5+0.4*sin(t)':eval=frame")
    ff("-filter_complex", src.format(d=SECONDS), "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", str(A / "normal.wav"))
    ff("-i", str(A / "normal.wav"), "-c:a", "libmp3lame", "-b:a", "64k", str(A / "src.mp3"))
    ff("-i", str(A / "normal.wav"), "-c:a", "aac", "-b:a", "64k", str(A / "src.m4a"))
    b = bytearray((A / "normal.wav").read_bytes())
    i, d = b.find(b"fmt "), b.find(b"data")
    c = bytearray(b)
    struct.pack_into("<IH", c, i + 8 + 8, 882000, 4)        # byte_rate/block_align wrong (the gurari Nyack corruption)
    (A / "corrupt.wav").write_bytes(c)
    s = bytearray(b)
    struct.pack_into("<I", s, d + 4, 44100 * 2 * 10)        # data chunk claims 10 s of the 60
    (A / "short.wav").write_bytes(s)
    (A / "empty.bin").write_bytes(b"")
    (A / "fake.pdf").write_bytes(b"%PDF-1.4\n" + b"x" * 5000)
    (A / "fake.html").write_bytes(b"<!DOCTYPE html><html><head><title>Google Drive</title></head><body>"
                                  + b"x" * 5000 + b"</body></html>")
    (A / "garbage.mp3").write_bytes((A / "src.mp3").read_bytes()[:4000] + os.urandom(2000))


def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def main():
    fails = 0

    def check(cond, msg):
        nonlocal fails
        print(("PASS " if cond else "FAIL ") + msg)
        fails += not cond

    with tempfile.TemporaryDirectory(prefix="drive-sync-test-audio-") as tmp:
        A = Path(tmp)
        make(A)
        out = A / "out"
        out.mkdir()
        # 1. normal inputs encode; output is deterministic; the block_align repair gives the same bytes as the clean WAV
        #    (when these fixes were made, outputs were also checked byte-identical to the pre-fix module's; that
        #    one-time comparison needs the old code and is not kept here)
        res = {f: new.normalize(A / f, out / f"{f}.mp3", TAGS) for f in ("normal.wav", "corrupt.wav", "src.mp3", "src.m4a")}
        new.normalize(A / "normal.wav", out / "normal_again.mp3", TAGS)
        check(sha(out / "normal.wav.mp3") == sha(out / "normal_again.mp3"), "normal.wav: output bytes are deterministic")
        check(sha(out / "corrupt.wav.mp3") == sha(out / "normal.wav.mp3"), "corrupt.wav (bad block_align) output == normal.wav output")
        for f in ("src.mp3", "src.m4a"):
            r = res[f]
            check(r["ok"] and abs(r["output"]["duration_decoded"] - SECONDS) < 0.2,
                  f"{f}: encodes, full {SECONDS} s out ({r['output']['duration_decoded']} s)")
        # 2. short data chunk: everything is decoded, with a warning
        rn = new.normalize(A / "short.wav", out / "short.mp3", TAGS)
        print(f"     short.wav: {rn['output']['duration_decoded']} s ok={rn['ok']} warnings={rn['warnings']}")
        check(abs(rn["output"]["duration_decoded"] - SECONDS) < 0.1 and abs(rn["source"]["duration_decoded"] - SECONDS) < 0.1,
              f"short.wav: output is the full {SECONDS} s")
        check(any("header length ignored" in w for w in rn["warnings"]), "short.wav: warning raised")
        check(sha(out / "short.mp3") == sha(out / "normal.wav.mp3"), "short.wav output == normal.wav output")
        # 3. not-audio verdicts
        for f, kind in (("empty.bin", "empty"), ("fake.pdf", "pdf"), ("fake.html", "html")):
            try:
                new.normalize(A / f, out / "x.mp3", TAGS)
                check(False, f"{f} raised")
            except new.NormalizeError as e:
                check(new.not_audio_kind(e.result) == kind and kind in new.NOT_AUDIO_KINDS,
                      f"{f}: not_audio_kind={new.not_audio_kind(e.result)}")
        try:
            new.normalize(A / "garbage.mp3", out / "g.mp3", TAGS)
            print("     garbage.mp3 decoded (salvaged)")
        except new.NormalizeError as e:
            check(new.not_audio_kind(e.result) is None, f"garbage.mp3 failure is not a not-audio verdict: {e}")
        # 4. a killed ffprobe/ffmpeg is a TransientError, not a verdict
        killer = A / "killer.sh"
        killer.write_text("#!/bin/sh\nkill -INT $$\nsleep 5\n")
        killer.chmod(0o755)
        saved = new.FFPROBE
        new.FFPROBE = str(killer)
        try:
            new.normalize(A / "src.mp3", out / "k.mp3", TAGS)
            check(False, "killed ffprobe raised")
        except new.TransientError as e:
            check(True, f"killed ffprobe -> TransientError ({e})")
        except new.NormalizeError as e:
            check(False, f"killed ffprobe -> plain NormalizeError ({e})")
        finally:
            new.FFPROBE = saved
        saved = new.FFMPEG
        new.FFMPEG = str(killer)
        try:
            new.probe(A / "src.mp3")
            check(False, "killed ffmpeg raised")
        except new.TransientError as e:
            check(True, f"killed ffmpeg (measure pass) -> TransientError ({e})")
        finally:
            new.FFMPEG = saved
        # 5. children run in their own session (a terminal Ctrl-C does not reach them)
        sid = A / "sid.sh"
        sid.write_text("#!/bin/sh\nps -o sid= -p $$\n")
        sid.chmod(0o755)
        r = new._run([str(sid)])
        check(int(r.stdout.split()[0]) != os.getsid(0), "child has its own session id")
        # 6. SIGINT to our whole process group mid-measure does not kill the decoder
        code = ("import sys,os,signal,importlib.util;signal.signal(signal.SIGINT, lambda *a: None);"
                f"s=importlib.util.spec_from_file_location('n',{str(NEW)!r});m=importlib.util.module_from_spec(s);"
                f"s.loader.exec_module(m);p=m.probe({str(A / 'normal.wav')!r});"
                "print(p['is_audio'], p['duration_decoded'], p['issues'])")
        pr = subprocess.Popen([sys.executable, "-B", "-c", code], stdout=subprocess.PIPE, start_new_session=True)
        for delay in (0.3, 0.5, 0.8):
            time.sleep(delay)
            try:
                os.killpg(pr.pid, signal.SIGINT)
            except ProcessLookupError:
                break
        o = pr.communicate()[0].decode()
        check(o.startswith(f"True {SECONDS}.0"), f"probe survives SIGINT to its process group: {o.strip()}")
    print("FAILURES:", fails)
    return fails


if __name__ == "__main__":
    sys.exit(main())
