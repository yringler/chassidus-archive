"""Offline tests of drive_cover.py. Run: python ytchassidus/scripts/test_drive_cover.py"""
import drive_cover as D

F = [{'item': 'x/drive:1', 'root': 'x/drive:1', 'title': "תניא פרק מ''ג חלק ב' - הרב נפתלי ערלנגר", 'duration_s': 3290.5},
     {'item': 'x/drive:2', 'root': 'x/drive:2', 'title': "תניא פרק מ''ג חלק ג' - הרב נפתלי ערלנגר", 'duration_s': 3291.0},
     {'item': 'x/drive:3', 'root': 'x/drive:2', 'title': "תניא פרק מ\"ג חלק ג' הרב נפתלי ערלנגר", 'duration_s': 3291.2}]


def one(title, dur):
    r = D.cover([{'n': 1, 'video_id': 'v', 'title': title, 'duration_s': dur}], F)
    return r[0]['recording'] if r else None


assert D.words("פרק מ''ג")[1] == D.words('פרק מ"ג')[1] == D.words('פרק מ״ג')[1] == ('h43',)
assert one("תניא פרק מ\"ג חלק ב' - הרב נפתלי ערלנגר | מעייני ישראל", 3291) == 'x/drive:1'
assert one("תניא פרק מ\"ג חלק ג' - הרב נפתלי ערלנגר", 3292) == 'x/drive:2', 'two copies of one recording are one'
assert one("תניא פרק מ\"ג חלק ד' - הרב נפתלי ערלנגר", 3291) is None, 'another part'
assert one("תניא פרק מ\"ג חלק ב' - הרב נפתלי ערלנגר", 3310) is None, 'another length'
assert one("תניא פרק מ\"ג חלק ב' - הרב זלמן גופין", 3291) is None, 'another teacher'
print('ok')
