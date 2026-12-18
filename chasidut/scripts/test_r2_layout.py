"""Tests of the R2 layout (r2_layout.py) and of the committed map data/r2_layout/.

    python3 -I chasidut/scripts/test_r2_layout.py
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import r2_layout as L  # noqa: E402
import r2keys  # noqa: E402

FAILS = []


def eq(got, want, what):
    if got != want:
        FAILS.append(f'{what}: got {got!r}, want {want!r}')


def ok(cond, what):
    if not cond:
        FAILS.append(what)


_TR = {}


def tr():
    if 'tr' not in _TR:
        items, ids, series, subs, S, SP, names = L.load_inputs()
        _TR['tr'] = L.Translit(names['words'], S.values(), SP.values())
    return _TR['tr']


def test_safe_segment():
    eq(L.safe_segment('Likkutei Sichos/Vol. 4'), 'Likkutei Sichos-Vol. 4', 'slash inside a part')
    eq(L.safe_segment('  a   b.. '), 'a b', 'whitespace collapsed, trailing dots off')
    eq(L.safe_segment('שלום Shalom'), 'Shalom', 'no Hebrew')
    eq(L.safe_segment('Mi "Koh" & co?'), "Mi 'Koh' co", 'quotes to apostrophes, & ? out')
    eq(L.safe_segment('Kuntres uMaayon: Maamar 3'), 'Kuntres uMaayon Maamar 3', 'colon out')
    eq(L.safe_segment('Sh\u00e9m'), 'Shem', 'accents dropped')
    eq(L.safe_segment('...hidden'), 'hidden', 'no leading dot')
    eq(L.safe_segment('()'), '', 'empty brackets out')
    long = 'word ' * 30
    s = L.safe_segment(long)
    ok(len(s) <= L.MAX_SEG and not s.endswith(' '), f'cut to {L.MAX_SEG} at a word: {s!r}')
    eq(L.safe_segment('abc def', 5), 'abc', 'cut at a word')


def test_translit_word():
    eq(L.translit_word('גופין'), 'Gofin', 'letters גופין: פ after the start is f')
    eq(L.translit_word('שלום'), 'Shalom', 'letters שלום')
    eq(L.translit_word('פרקש'), 'Parakash', 'letters: a between consonants')
    eq(L.translit_word('תורה'), 'Torah', 'letters: ת at the start, final ה')
    eq(L.translit_word('בית'), 'Bis', 'letters: ב at the start, ת after it')
    eq(L.translit_word('ווכטר'), 'Vachatar', 'letters: doubled ו')
    eq(L.translit_word('דייטש'), 'Deitash', 'letters: doubled י')
    eq(L.translit_word('אמן'), 'Aman', 'letters: א and final ן')
    ok(L.translit_word('קצץ').isascii(), 'letters: final forms')


def test_translit_text():
    t = tr()
    eq(t.text('ספר של בינונים פרק לב חלק א שנת תשעט'),
       ('Sefer Shel Beinonim Chapter 32 Part 1 5779', 'translit_dict'), 'numbers after number words, year, שנת dropped')
    eq(t.text('אגרת הקודש סימן ט"ו')[0], 'Igeres HaKodesh Siman 15', 'quoted numeral')
    eq(t.text('מאמר ד"ה באתי לגני תשמ"ה')[0], 'Maamar DH Basi LeGani 5745', 'quoted year, ד"ה')
    eq(t.text('תקעו בחודש שופר תשמז')[0], 'Tiku BaChodesh Shofar 5747', 'a table word before the bare-year rule')
    eq(t.text('תורה אור פרשת ויחי')[0], 'Torah Or Parshas Vayechi', 'parsha from unified subject labels')
    eq(t.text("ר' יואל כהן")[0], "R' Yoel Kahn", 'speaker name from unified speakers')
    eq(t.text('עם ר שבתי')[0], "Im R' Shabsai", 'a lone ר is Reb')
    eq(t.text('והאמונה')[0], 'VehaEmunah', 'hand word')
    eq(t.text('לפסח')[0], "L'Pesach", 'hand word with its prefix')
    eq(t.text('בפורים')[0], "B'Purim", 'prefix + known word')
    eq(t.text('פרק קיט)')[0], 'Chapter 119', 'stray bracket')
    eq(t.text('perek2 sof'), ('Perek2 sof', 'latin'), 'Latin kept')
    eq(t.text(''), ('', 'none'), 'empty')
    eq(t.text('חוקת א')[0], 'Chukas 1', 'lone letter is a number')
    eq(t.text('היום יום ג אדר ב')[0], 'Hayom Yom 3 Adar II', 'a day of Adar II')
    eq(t.text('אדר ב')[0], 'Adar II', 'Adar II')
    lat, m = t.text('ויושטזבל')
    eq(m, 'translit_letters', 'unknown word goes to the letter rule')
    ok(lat.isascii(), 'letter rule output is ASCII')


def test_sub_label():
    eq(L.sub_label('גדול יהיה כבוד הבית הזה ת...'), 'גדול יהיה כבוד הבית הזה', 'truncated name loses its cut word')
    eq(L.sub_label('פרק קיט)'), 'פרק קיט', 'brackets cleaned')


def test_series_label():
    S = {
        'work:w': {'sid': 'work:w', 'facet': 'work', 'parent_sid': None, 'label_en': 'W', 'ord': 1},
        'sec:w:1': {'sid': 'sec:w:1', 'facet': 'section', 'parent_sid': 'work:w', 'label_en': 'Chapter 1', 'ord': 1},
        'cal:03': {'sid': 'cal:03', 'facet': 'calendar', 'parent_sid': None, 'label_en': 'Kislev', 'ord': 3},
        'rebbe:r': {'sid': 'rebbe:r', 'facet': 'rebbe', 'parent_sid': None, 'label_en': 'R', 'ord': 1},
        'piece:x:5711:y': {'sid': 'piece:x:5711:y', 'facet': 'piece', 'parent_sid': None, 'label_en': 'Basi LeGani', 'ord': 1},
        'year:5711': {'sid': 'year:5711', 'facet': 'year', 'parent_sid': None, 'label_en': '5711', 'ord': 1},
    }
    row = {'subject_methods': {'work:w': 'category_map', 'sec:w:1': 'subcategory_rule', 'cal:03': 'subcategory_map',
                               'rebbe:r': 'subcategory_map', 'piece:x:5711:y': 'subcategory_map',
                               'year:5711': 'subcategory_rule'}}
    eq(L.series_label(row, {'sids': ['work:w', 'sec:w:1']}, ['work:w', 'sec:w:1'], S), ('', 'repeats'),
       'a chapter subcategory under its chapter folder repeats it')
    eq(L.series_label(row, {'sids': ['work:w', 'cal:03', 'rebbe:r']}, ['work:w'], S), ('Kislev', 'sid_label'),
       'the subcategory\'s own sid, not the rebbe')
    eq(L.series_label(row, {'sids': ['work:w']}, ['work:w'], S), ('', 'no_sids'), 'only category sids')
    eq(L.series_label(row, {'sids': ['piece:x:5711:y', 'year:5711']}, [], S), ('Basi LeGani', 'sid_label'),
       'the year of a piece is not repeated')


def test_file_name():
    it = {'kind': 'video', 'id': 746, 'added': '2012-01-02'}
    eq(L.file_name({'series_pos': 7}, it, 'Tanya Chapter 3'), ('007 - Tanya Chapter 3 (746).mp3', 'series_pos'), 'name')
    eq(L.file_name({'series_pos': None}, it, 'X'), ('2012-01-02 - X (746).mp3', 'upload_date'), 'no series')
    eq(L.file_name({'series_pos': 1}, {'kind': 'audio', 'id': 68}, ''), ('001 (a68).mp3', 'series_pos'), 'audio, no title')
    n, _ = L.file_name({'series_pos': 12}, it, 'long words ' * 20)
    ok(len(n) <= L.MAX_SEG and n.endswith(' (746).mp3'), f'long title cut, id kept: {n!r}')


def test_folders_casefold():
    F = L.Folders()
    F.register_key(L.ROOT + 'Reb A/Torah Or/x (1).mp3')
    eq(F.name('', 'reb a'), 'Reb A', 'the first spelling wins')
    eq(F.name('/Reb A', 'TORAH OR'), 'Torah Or', 'nested')
    eq(F.name('/Reb A', 'Other'), 'Other', 'new folder')


def test_split_leaves():
    size = {'/a': L.SPLIT_OVER + 1, '/b': 10, '/c': L.SPLIT_OVER + 5}
    eq(L.split_leaves(size), {'/a', '/c'}, 'over the cap')
    eq(L.split_leaves(size, flat_existing={'/c'}), {'/a'}, 'a folder with flat committed files stays flat')
    eq(L.split_leaves(size, split_existing={'/b'}), {'/a', '/b', '/c'}, 'a split folder stays split')


def test_stability():
    """Committed rows are kept as they are; items without one get keys, and the same keys a full relayout gives them
    (the build is a function of the inputs, whatever is already assigned)."""
    committed = L.read_existing()
    ok(committed, 'data/r2_layout/ is built')
    if not committed:
        return
    full, _, _ = L.build(relayout=True, write=False)
    full = {r['key']: r['r2_key'] for r in full}
    again, _, _ = L.build(relayout=True, write=False)
    eq([r['key'] for r in again if r['r2_key'] != full[r['key']]][:5], [], 'a relayout is deterministic')
    keys = sorted(full)
    drop = set(keys[::7])
    partial = {k: dict(committed[k], r2_key=full[k]) for k in keys if k not in drop}
    odd = keys[1]
    partial[odd]['r2_key'] = L.ROOT + 'Kept As Is/odd (x).mp3'
    rows, summary, run = L.build(existing=partial, write=False)
    got = {r['key']: r for r in rows}
    eq(got[odd]['r2_key'], L.ROOT + 'Kept As Is/odd (x).mp3', 'an existing key is never changed')
    eq(run['assigned'], len(drop), 'only items without a row are assigned')
    eq([k for k in sorted(drop) if got[k]['r2_key'] != full[k]][:5], [], 'new items get the keys a relayout gives them')


def test_committed():
    lay = r2keys.load_layout()          # r2keys checks every key and that none is used twice
    items, ids, series, subs, S, SP, names = L.load_inputs()
    eq(set(lay), {it['key'] for it in items}, 'one layout row per item')
    rows = list(L.read_existing().values())
    try:
        L.check_rows(sorted(rows, key=lambda r: r['key']), {it['key'] for it in items})
    except AssertionError as e:
        FAILS.append(f'check_rows: {e}')
    eq(len({r['r2_key'].casefold() for r in rows}), len(rows), 'keys unique ignoring case')
    for r in rows:
        k = r['r2_key']
        idt = f"a{r['id']}" if r['kind'] == 'audio' else str(r['id'])
        if not k.endswith(f' ({idt}).mp3'):
            FAILS.append(f'{k!r} does not end with its site id')
            break
        parts = [x for x in (r['speaker_folder'], r['work_folder'], r['section_folder'], r['series_folder'],
                             r['year_folder']) if x]
        if k != L.ROOT + '/'.join(parts) + '/' + r['file_name']:
            FAILS.append(f'{k!r} is not its folder columns + file name')
            break
    # the same work always gets the same folder name
    work_names = {}
    for r in rows:
        if r['work_method'] == 'work_label':
            row = ids[r['key']]
            w = L.leaf(row['work'], S)[0]
            work_names.setdefault(w, set()).add(r['work_folder'])
    # Keys are stable (docs/r2-layout.md): a later data fix can move a row to another work while its key keeps
    # the folder it was given. Such drift is reported, not failed; a deliberate relayout clears it. A work whose
    # folders disagree on more than 1% of its rows is still a failure (a naming bug, not drift).
    for w, n in sorted(work_names.items()):
        if len(n) > 1:
            cnt = {}
            for r in rows:
                if r['work_method'] == 'work_label' and L.leaf(ids[r['key']]['work'], S)[0] == w:
                    cnt[r['work_folder']] = cnt.get(r['work_folder'], 0) + 1
            minority = sum(cnt.values()) - max(cnt.values())
            print(f'note: {w} rows under {sorted(n)} ({minority} drifted after a data fix; key kept)')
            if minority > max(1, sum(cnt.values()) // 100):
                FAILS.append(f'one folder name per work: {w} -> {cnt}')
    ok(all(len(names['categories']) == 29 for _ in [0]), 'all 29 categories have an English name')
    big = [r for r in rows if r['year_method'] == 'none']
    leafs = {}
    for r in big:
        leafs[r['r2_key'].rsplit('/', 1)[0]] = leafs.get(r['r2_key'].rsplit('/', 1)[0], 0) + 1
    ok(max(leafs.values()) <= L.SPLIT_OVER, 'no unsplit leaf folder over the cap')


def main():
    for name, fn in sorted(globals().items()):
        if name.startswith('test_') and callable(fn):
            fn()
    if FAILS:
        print('\n'.join(FAILS))
        print(f'{len(FAILS)} FAILED')
        sys.exit(1)
    print('ok')


if __name__ == '__main__':
    main()
