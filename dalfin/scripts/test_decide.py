"""python3 dalfin/scripts/test_decide.py: the rules of decide.py on real titles."""
from decide import decide, settle

H = 1800
CASES = [
    ('include', 2354, "Hechaltzu chptr 25- Marriage is greater than chemistry", H, ['Hechaltzu']),
    ('include', 2507, "Maamar Mayim Rabim 1977 #2- Is your work a lifestyle", H, ['Maamar, Mayim Rabim, 1977', 'Tel Aviv']),
    ('include', 474, "Practical Chasidus w R' Dalfin - Amar Rabi 1941 #7", 480, []),
    ('include', 1002, "Simcha #13 - Ultimate Joy", 1140, ['Maamarim']),
    ('include', 1580, "Existence is it Real? Am I Real?", H, ['Tanya', 'Maamarim']),
    ('include', 379, "Yud Tes Kislev Farbrengen 2025,  for Anash shuls in Cleveland, OH", 10740, ['Podcasts', 'Farbrengens']),
    ('wait', 1694, "Israel: Kavana, focus and intent is underlying weapon", H, ['Tanya', 'Maamarim']),
    ('wait', 729, "Avoid Adultery", H, []),
    ('wait', 2099, "Yeshiva University and Chasidus. Young Israel of Teaneck", 3780, ['Farbrengens']),
    ('exclude', 1335, "Zionism #13-Is Religious Zionism included", H, ['Maamarim']),
    ('exclude', 2459, "Breathwork, Therapy, Medicinal Cannabis do we need it?", H, []),
    ('exclude', 2454, "Drinking Mashke, alcohol isn't Chasidic!", H, []),
    ('exclude', 509, "Constructive Criticism - 11 of 31", 480, ['Constructive Criticism']),
    ('include', 763, "Rebbe at JFK 1956 - Torah Vodaas", 660, ['History']),
    ('include', 739, "Speciality of Reb Meilech Zwiebel's Farbrengen in honor of his yahrtzeit", 780, ['Tributes']),
    ('include', 1185, "R' Aron Kotler learned Kabbala, Tanya and believed in Rebbes", 720, ['History']),
    ('include', 413, "Maamar v'Im Ruach HaMoishel #3 1924 - Criteria for Constructive Criticism", 2280, []),
    ('wait', 577, "Pesach 1970s Boro Park", 540, ['History']),
    ('exclude', 1317, "Israeli Election: Netanyahu- Sincerity", 540, ['History']),
    ('exclude', 122, "IMAGINE being there!", None, []),
    ('include', 1149, "Nigun - Achein Ata: Emphasize the Positive not the Negative", 198, ['Nigunim']),
    ('include', 1459, "Do you really love your job? How to love it when it's difficult", 603, ['Nigunim']),
    ('exclude', 2380, '"All I want is a You, You Bekeshe" - Rebuttal of viral song', 159, ['Nigunim']),
    ('include', 1219, "Nigun: Nyet Nyet Nikava - There is only G-d and nothing else", 246, []),
    ('exclude', 151, "Chabad yeshiva Cincinnati, July 23, 2024 Nigun Avinu Malkeinu", None, ['Farbrengens']),
    ('exclude', 2154, "Ramat Beit Shemesh #3 Farbrengen- Nigun", 60, ['Farbrengens']),
]
bad = [(c, decide(*c[1:])) for c in CASES if decide(*c[1:])[0] != c[0]]
for c, got in bad:
    print('FAIL', c, got)
W, X, I = ('wait', 'r', ''), ('exclude', 'clip', ''), ('include', 'text_title', '')
YES, REST = {'decision': 'include'}, {'decision': 'exclude'}
for res, review, want in [(W, YES, 'include'), (W, REST, 'exclude'), (W, None, 'wait'), (X, YES, 'exclude'), (I, REST, 'include')]:
    if settle(res, review)[0] != want:
        bad.append((res, review))
        print('FAIL settle', res, review)
print('FAILURES:', len(bad))
raise SystemExit(bool(bad))
