"""python3 annotations/scripts/test_check_repo.py      (no network, no model; writes only to a temporary folder)"""
import json
import os
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import check_repo as K               # noqa: E402
import results as R                  # noqa: E402
from test_annotations import result  # noqa: E402

QID, NAME = "yt:1234", "0123456789abcdef.v1.0-text.opus"
CORE = f"results/yt/34/1234/{NAME}.core.json"


class Repo(unittest.TestCase):
    """A private repository with one right result; each test spoils one thing."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.repo = tmp.name
        K.git(self.repo, "init", "-q")
        made = {"qid": QID, "transcript_content_id": NAME[:16], "instructions": "v1.0-text", "model": "opus"}
        self.core, self.items = ({"made": made, **x} for x in result())
        R.save(self.repo, QID, NAME, self.core, self.items)
        R.record(self.repo, "s1", {"job": "j", "qid": QID, "status": "done", "name": NAME, "at": "2026-12-23T00:00:00Z"})
        self.commit()

    def commit(self):
        K.git(self.repo, "add", "-A")
        K.git(self.repo, "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", "commit", "-q", "-m", "t")

    def put(self, path, text):
        p = os.path.join(self.repo, path)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8", newline="\n") as f:
            f.write(text)

    def says(self, *words):
        """One error, with these words in it."""
        err, _ = K.check(self.repo)
        self.assertEqual(len(err), 1, err)
        for w in words:
            self.assertIn(w, err[0])

    def second(self, core, items=None, name=NAME.replace("opus", "sonnet"), model="sonnet"):
        """Another result beside the right one."""
        made = dict(self.core["made"], model=model)
        R.save(self.repo, QID, name, dict(core, made=made), dict(items or self.items, made=made))
        self.commit()

    def test_a_right_repository_has_no_errors(self):
        self.put("overrides/approved.jsonl", json.dumps({"qid": QID, "result": NAME}) + "\n")
        self.put("notes/a.json", '{"text_en": "a", "text_he": "א"}')
        self.assertEqual(K.check(self.repo), ([], 1))

    def test_ratings_missing_from_a_newer_result(self):
        core = dict(self.core)
        del core["ratings"]
        made = dict(self.core["made"], instructions="v1.2-text")
        R.save(self.repo, QID, NAME.replace("v1.0", "v1.2"), dict(core, made=made), dict(self.items, made=made))
        self.commit()
        self.says("v1.2-text", "ratings is missing")

    def test_ratings_from_notes(self):
        row = {"qid": QID, "result": NAME, "ratings": {"background": 1, "complexity": 2, "kabbalah": 3, "explained": 1}, "from": "notes",
               "instructions": "v1.2", "model": "opus", "date": "2026-12-31T00:00:00Z"}
        self.put("ratings/r1-001.jsonl", json.dumps(row) + "\n")
        self.assertEqual(K.check(self.repo)[0], [])
        self.put("ratings/r1-001.jsonl", json.dumps({**row, "result": "other"}) + "\n")
        self.says("ratings/r1-001.jsonl:1", "no result other")
        self.put("ratings/r1-001.jsonl", json.dumps({**row, "ratings": {**row["ratings"], "kabbalah": 4}}) + "\n")
        self.says("kabbalah", "4")

    def test_form(self):
        self.second({k: v for k, v in self.core.items() if k != "covers"})
        self.says("sonnet", "covers is missing")

    def test_one_language_only(self):
        self.second(dict(self.core, card=dict(self.core["card"], summary_he=None)))
        self.says("sonnet", "summary_he is null")

    def test_the_place_and_the_file_disagree(self):
        self.second(self.core, model="opus")
        err, _ = K.check(self.repo)
        self.assertEqual([("made.model" in e) for e in err], [True, True])

    def test_one_half_missing(self):
        self.put(CORE.replace("opus", "sonnet"), R.dump(dict(self.core, made=dict(self.core["made"], model="sonnet"))))
        self.says("only its core file")

    def test_a_file_in_the_wrong_folder_or_with_another_name(self):
        self.put("results/yt/35/1234/" + os.path.basename(CORE), "{}")
        self.says("not in its folder")
        os.remove(os.path.join(self.repo, "results/yt/35/1234", os.path.basename(CORE)))
        self.put("results/yt/34/1234/notes.txt", "x")
        self.says("not a result's name")

    def test_a_file_that_does_not_read(self):
        for path in ("config/names.json", "wanted/batches/b1.json", "guides/g/chapter-01.json"):
            self.put(path, "<<<<<<< HEAD")
            self.says(path, "does not read")
            os.remove(os.path.join(self.repo, path))

    def test_status_lines(self):
        for row, word in (({"job": "j", "qid": QID, "status": "done", "name": "x", "at": "t"}, "not in results/"),
                          ({"job": "j", "qid": QID, "status": "failed", "at": "t"}, "reason missing"),
                          ({"job": "j", "qid": QID, "status": "maybe", "at": "t"}, "status 'maybe'")):
            self.put("status/s2.jsonl", json.dumps(row) + "\n")
            self.says("status/s2.jsonl:1", word)
        self.put("status/s2.jsonl", '{"job": \n')
        self.says("status/s2.jsonl:1", "does not read")

    def test_an_approval_of_a_result_that_is_not_there(self):
        self.put("overrides/approved.jsonl", json.dumps({"qid": QID, "result": "x"}) + "\n")
        self.says("no result x")

    def test_a_saved_result_that_was_changed_until_it_is_put_back(self):
        before = R.dump(self.core)
        self.put(CORE, R.dump(dict(self.core, covers=[])) + "\n")
        self.commit()
        self.says(CORE, "changed after it was saved")
        self.put(CORE, before)
        self.commit()
        self.assertEqual(K.check(self.repo)[0], [])

    def test_a_saved_result_that_was_deleted(self):
        for part in ("core", "items"):
            os.remove(os.path.join(self.repo, CORE.replace("core", part)))
        os.remove(os.path.join(self.repo, "status/s1.jsonl"))
        self.commit()
        err, _ = K.check(self.repo)
        self.assertEqual([e.endswith("deleted; a new result is a new file") for e in err], [True, True])

    def test_a_shallow_clone_is_refused(self):
        self.commit_twice()
        with tempfile.TemporaryDirectory() as d:
            subprocess.run(["git", "clone", "-q", "--depth", "1", "file://" + self.repo, d], check=True)
            self.assertIn("shallow", K.changed(d)[0])

    def commit_twice(self):
        self.put("README.md", "x")
        self.commit()


if __name__ == "__main__":
    unittest.main()
