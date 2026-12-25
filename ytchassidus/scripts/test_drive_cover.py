"""Offline tests of drive_cover.py. Run: python ytchassidus/scripts/test_drive_cover.py"""
import drive_cover as D

f = D.features
assert f("פרק מ''ג")['chapters'] == f('פרק מ"ג')['chapters'] == f('פרק מ״ג')['chapters'] == {43}
assert f('(ט"ו סיון תשע"ט)')['date'] == f('(טו סיון תשעט)')['date'] == f('15 Sivan 5779')['date'] == (5779, 9, 15)
assert f("(ז' מנחם-אב תשע''ז)")['date'] == f('7 Menachem-Av 5777')['date'] == (5777, 11, 7)
assert f("(י' מרחשון תש\"פ)")['date'] == f('10 MarCheshvan 5780')['date']
assert f("קונטרס - הרב דייטש 25 (ט' מרחשון תשע\"ח)")['numbers'] == f('Shiur #25')['numbers'] == {25}
assert f('ד_ה כבוד מלכותך תרס_א')['words'] == f("ד''ה כבוד מלכותך תרס\"א")['words']
assert f("אגרת התשובה פרק ו' חלק ד'")['numbers'] == {4}

T = "הרב נפתלי ערלנגר"
F = [{'item': 'x/drive:1', 'root': 'x/drive:1', 'title': f"תניא פרק מ''ג חלק ב' - {T}", 'duration_s': 3290.5},
     {'item': 'x/drive:2', 'root': 'otzer:7', 'title': f"תניא פרק מ''ג חלק ג' - {T}", 'duration_s': 3291.0},
     {'item': 'x/drive:3', 'root': 'x/drive:3', 'title': 'Shiur #102 - 25 Shevat 5781', 'folder': 'ספר התניא', 'duration_s': 3081.2}] \
    + [{'item': f'x/drive:f{k}', 'root': '', 'title': f'filler{k} words{k} none{k}', 'duration_s': 100 + k} for k in range(400)]
videos = lambda t, d: [{'n': 1, 'title': t, 'duration_s': d}] + [{'n': k + 2, 'title': F[k + 3]['title'], 'duration_s': 100 + k} for k in range(400)]


def one(title, dur):
    r, facts = D.cover(videos(title, dur), F)
    assert facts['mark'] is not None and len(r) >= 400
    return r[1][2]['item'] if 1 in r else None


assert one(f"תניא פרק מ\"ג חלק ב' - {T} | מעייני ישראל", 3291) == 'x/drive:1'
assert one(f"תניא פרק מ\"ג חלק ג' - {T}", 3292) == 'x/drive:2'
assert one(f"תניא פרק מ\"ג חלק ד' - {T}", 3291) is None, 'another part'
assert one(f"תניא פרק מ\"ד חלק ב' - {T}", 3291) is None, 'another chapter'
assert one(f"תניא פרק מ\"ג חלק ב' - {T}", 3310) is None, 'another length'
assert one("הלכות ציצית - הרב קרישבסקי", 3291) is None, 'another class of the same length'
assert one('ספר התניא - הרב דייטש 102 [פרק נב] (כ"ה שבט תשפ"א)', 3082) == 'x/drive:3', 'the same date in English'
assert one('ספר התניא - הרב דייטש 102 [פרק נב] (כ"ו שבט תשפ"א)', 3082) is None, 'another date'
same = [{'item': f'x/drive:{k}', 'root': '', 'title': 'one title', 'duration_s': 1000 + k} for k in range(300)]
assert D.cover([{'n': k, 'title': 'one title', 'duration_s': 1000 + k} for k in range(300)], same)[1]['mark'] is None, 'a source where chance does as well covers nothing'
print('ok')
