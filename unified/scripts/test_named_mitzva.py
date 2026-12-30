"""Every class on Derech Mitzvosecha is under its mitzvah (or under a maamar at the end of the sefer), in every source.

    python3 -I unified/scripts/test_named_mitzva.py

2026-12-30: 105 classes were under no mitzvah, most of them from sources added the week before, whose import did not read the
mitzvah from the title. Run this after an import: a class it lists needs a name in vocab/works.json `title_sections`, a rule in
its source's fields_map.json or archive_map.json, or, where its transcript says, an entry in the source's overrides/pieces.json."""
import glob
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
MONO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(MONO, 'chasidut', 'scripts'))
import archive_rules as CR  # noqa: E402

WORK = 'work:derech_mitzvosecha'
SEC = 'sec:derech_mitzvosecha:'


def rows(path):
    for f in sorted(glob.glob(os.path.join(MONO, path, '*.jsonl'))):
        with open(f, encoding='utf-8') as fh:
            yield from map(json.loads, fh)


class Titles(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.sections = CR.section_index(list(rows('unified/data/subjects')))
        with open(os.path.join(MONO, 'unified', 'data', 'vocab', 'works.json'), encoding='utf-8') as f:
            cls.works = {w['id']: w for w in json.load(f)['works']}

    def test_names(self):
        for title, want in (
                ('Derech Mitzvosecha Ner Chanuka #6 - All Beginnings are Difficult but Vital', 'נר_חנוכה'),
                ('Derech Mitzvosecha Mini Meilech #1 - King: Who, what & When', 'מינוי_מלך'),
                ('Derech Mitzvosecha: Vidu vTeshuva #2- Don\'t Give Negative Energy more Life', 'וידוי_ותשובה'),
                ('Derech Mitzvosecha Birchas Kohanim #1 - Blessings of wealth', 'ברכת_כהנים'),
                ('דרך מצותיך מצות ציצית (דף יד, ע"א) - הרב נפתלי גרינפעלד 07', 'ציצית'),
                ('דרך מצותיך מצות אחדות השם (דף נט, ע"ב) - הרב אפרים פיקארסקי', 'אחדות_השם'),
                ('דרך מצוותיך ציצית חלק ב', 'ציצית'),
                ('Derech Mitzvosecha #4- Excluding sinners is excluding yourself', None),
                ('Derech Mitzvosecha: Ner Chanuka and Tzitzis', None)):              # two mitzvos: a person decides
            self.assertEqual(CR.mitzva_of_title(title, self.sections, self.works), want and SEC + want, title)

    def test_names_are_sections(self):
        known = {r['sid'] for r in rows('unified/data/subjects')}
        for slug in set(self.works['derech_mitzvosecha']['title_sections'].values()):
            self.assertIn(SEC + slug, known)


class EveryClass(unittest.TestCase):
    def test_every_class_has_a_mitzva(self):
        lost, seen = [], 0
        for path in ['unified/data/recordings', 'gurari/data/catalog/files'] + [
                os.path.relpath(p, MONO) for p in sorted(glob.glob(os.path.join(MONO, '*', 'data', 'archive_ids')))]:
            for r in rows(path):
                text = json.dumps(r, ensure_ascii=False)
                if WORK not in text:
                    continue
                seen += 1
                if SEC not in text and 'piece:derech_mitzvosecha:' not in text:
                    lost.append(f"{path} {r.get('rid') or r.get('key')} {r.get('title') or ''}")
        self.assertGreater(seen, 1000)
        self.assertEqual(lost, [], 'classes on Derech Mitzvosecha under no mitzvah')


if __name__ == '__main__':
    unittest.main()
