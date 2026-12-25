"""Run every drive-sync regression test and print a pass/fail summary.

Run: python3 drive-sync/tests/run_all.py   (exits non-zero if any check fails or any test file crashes)
Needs ffmpeg/ffprobe on PATH and boto3 installed (only for its exception classes; no R2 access, no network).
"""
import os, subprocess, sys, time
from pathlib import Path

TESTS = Path(__file__).resolve().parent
FILES = ["test_sync.py", "test_audio.py", "test_todo.py", "test_tables.py", "test_derived_fields.py",
         "test_audio_match.py", "test_copy.py"]


def main():
    env = dict(os.environ, PYTHONDONTWRITEBYTECODE="1")
    results = []
    for name in FILES:
        print(f"===== {name}", flush=True)
        t0 = time.time()
        p = subprocess.run([sys.executable, str(TESTS / name)], cwd=TESTS, env=env, capture_output=True, text=True)
        sys.stdout.write(p.stdout)
        sys.stderr.write(p.stderr)
        lines = p.stdout.splitlines()
        passed = sum(ln.startswith("PASS ") for ln in lines)
        failed = sum(ln.startswith("FAIL ") for ln in lines)
        finished = any(ln.startswith("FAILURES:") for ln in lines)
        ok = p.returncode == 0 and failed == 0 and finished
        results.append((name, passed, failed, p.returncode, finished, ok, time.time() - t0))
    print("\n===== summary")
    for name, passed, failed, rc, finished, ok, dt in results:
        note = "" if finished else "  (did not finish)"
        print(f"{'OK  ' if ok else 'FAIL'} {name:<15} {passed:>3} passed, {failed:>2} failed, exit {rc}, {dt:.0f} s{note}")
    total_p = sum(r[1] for r in results)
    total_f = sum(r[2] for r in results)
    all_ok = all(r[5] for r in results)
    print(f"{'ALL PASSED' if all_ok else 'FAILED'}: {total_p} passed, {total_f} failed")
    return 0 if all_ok else 1


if __name__ == "__main__":
    sys.exit(main())
