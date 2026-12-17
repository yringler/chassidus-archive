import { describe, expect, it } from 'vitest';
import { analyze, lower, makeExists, pageRules, parseArgs, rises, tally, urlOf, type Failure, type PageCtx } from './consumable';

const ctx = (over: Partial<PageCtx> = {}): PageCtx => ({
  site: 'archive',
  rel: 'x/y.html',
  url: '/x/y',
  home: false,
  recording: false,
  exists: () => true,
  ...over,
});
const crumbs = '<nav aria-label="Breadcrumb"><ol><li><a href="/">Home</a></li><li aria-current="page">Here</li></ol></nav>';
const recs = (n: number) => Array.from({ length: n }, (_, i) => `<li class="rec"><a href="/r/${i}">Row ${i}</a></li>`).join('');
const page = (main: string, head = crumbs) => `<!DOCTYPE html><html><body class="shiurim-archive-page page-x">${head}<main id="main"><h1>T</h1>${main}</main></body></html>`;
const rules = (html: string, c: Partial<PageCtx> = {}) => pageRules(analyze(html, c.site ?? 'archive'), ctx(c)).map((h) => h.rule);

describe('weight', () => {
  it('counts rows, headings and list items over the base', () => {
    const f = analyze(page(`<h2>A</h2><ol>${recs(10)}</ol><ul><li>x</li><li>y</li></ul>`), 'archive');
    expect(f.weight).toBe(450 + 40 + 10 * 33 + 2 * 24);
  });
  it('leaves out what is inside a closed details, but counts its summary (archive: a summary heading is 30 px)', () => {
    const closed = analyze(page(`<details data-sec id="g-a"><summary><h2>A</h2></summary><ol>${recs(50)}</ol></details>`), 'archive');
    expect(closed.weight).toBe(450 + 30);
    const open = analyze(page(`<details data-sec id="g-a" open><summary><h2>A</h2></summary><ol>${recs(50)}</ol></details>`), 'archive');
    expect(open.weight).toBe(450 + 30 + 50 * 33);
    const plain = analyze(page(`<details><summary>More</summary><p>x</p></details>`), 'archive');
    expect(plain.weight).toBe(450 + 44);
  });
  it('hides the summary of a details nested in a closed one', () => {
    const f = analyze(page(`<details data-sec id="g-a"><summary><h2>A</h2></summary><details data-sec id="g-b"><summary><h3>B</h3></summary><ol>${recs(3)}</ol></details></details>`), 'archive');
    expect(f.weight).toBe(450 + 30);
    expect(f.groups.map((g) => [g.id, g.depth, g.rows])).toEqual([
      ['g-a', 1, 3],
      ['g-b', 2, 3],
    ]);
  });
  it('weighs a [data-grid] index by its lines, not its cells', () => {
    const cells = (n: number) => Array.from({ length: n }, (_, i) => `<li><a href="#d-${i}">${i}</a></li>`).join('');
    // a month: 30 cells on one line
    const month = analyze(page(`<nav data-sec-index data-grid="month"><ol class="cells">${cells(30)}</ol></nav>`), 'archive');
    expect(month.weight).toBe(450 + 60 + 28);
    // a year: one line per month row, whatever its cells
    const months = Array.from({ length: 13 }, (_, m) => `<li><span class="m"><a href="#g-m${m}">M</a> <span class="n">3</span></span><ol class="cells">${cells(30)}</ol></li>`).join('');
    const year = analyze(page(`<nav data-sec-index data-grid="year"><ol>${months}</ol></nav>`), 'archive');
    expect(year.weight).toBe(450 + 60 + 13 * 28);
    // a strip of 40 part ranges: two lines
    const strip = analyze(page(`<nav data-sec-index data-grid="parts"><h2>Parts</h2><ol>${cells(40)}</ol></nav>`), 'archive');
    expect(strip.weight).toBe(450 + 60 + 40 + 2 * 28);
  });
  it('counts a class in ul.classes as its parts for the index (R4)', () => {
    const cls = (n: number) => `<li><a href="/c/${n}">C</a> <span class="count"><t-e>${n} parts</t-e><t-h>${n} חלקים</t-h></span></li>`;
    const html = (say: number) =>
      page(
        `<nav data-sec-index><ol><li><a href="#g-a">A</a> <span class="n">${say}</span></li></ol></nav>` +
          `<details data-sec id="g-a"><summary><h2>A</h2></summary><ul class="classes">${cls(12)}${cls(7)}</ul><ol>${recs(2)}</ol></details>`,
      );
    expect(analyze(html(21), 'archive').groups[0]!.rows).toBe(21);
    expect(rules(html(21))).not.toContain('R4');
    expect(rules(html(4))).toContain('R4');
  });
  it('takes an index entry to an id inside a group as that group\'s entry (R4)', () => {
    const html = (to: string) =>
      page(
        `<nav data-sec-index data-grid="month"><ol class="cells"><li><a href="${to}">3</a></li></ol></nav>` +
          `<details data-sec id="g-d1"><summary><h2>Days 1–10</h2></summary><h3 id="d-03">3</h3><ol>${recs(2)}</ol></details>`,
      );
    expect(rules(html('#d-03'))).not.toContain('R4');
    expect(rules(html('#d-04'))).toContain('R4');
  });
  it('counts closed group summaries in .ms-secs-grid at half height', () => {
    const groups = (n: number) => Array.from({ length: n }, (_, i) => `<details class="ms-group" data-sec id="g-${i}"><summary><h2>G</h2></summary><ul><li class="ms-row">r</li></ul></details>`).join('');
    const flat = analyze(page(groups(10)), 'mini');
    const grid = analyze(page(`<div class="ms-secs-grid">${groups(10)}</div>`), 'mini');
    expect(flat.weight - grid.weight).toBe(10 * 20);
  });
  it('uses the compact row height inside .ms-list-c on collections', () => {
    const rows = (n: number) => Array.from({ length: n }, () => '<li class="ms-row"><span class="ms-row-t">t</span></li>').join('');
    const wide = analyze(`<main data-module="site:x"><ol class="ms-list">${rows(10)}</ol></main>`, 'mini');
    const tight = analyze(`<main data-module="site:x"><ol class="ms-list ms-list-c">${rows(10)}</ol></main>`, 'mini');
    expect(wide.weight).toBe(650 + 650);
    expect(tight.weight).toBe(650 + 300);
    expect(tight.module).toBe('site:x');
  });
  it('counts inline lists and indexes as lines', () => {
    const f = analyze(page(`<ul class="chips">${'<li><a href="#">c</a></li>'.repeat(11)}</ul>`), 'archive');
    expect(f.weight).toBe(450 + 2 * 28); // 6 chips a line
  });
  it('counts sibling strips, ticks and lists of chip links as lines', () => {
    const strip = analyze(page(`<ol class="ms-sib-strip">${'<li><a href="#">1</a></li>'.repeat(10)}</ol><ol class="ms-ticks">${'<li></li>'.repeat(5)}</ol>`), 'mini');
    expect(strip.weight).toBe(650 + 2 * 28 + 28);
    const links = analyze(page(`<ul>${'<li><a class="ms-chip" href="#">t</a></li>'.repeat(6)}<li>plain</li></ul>`), 'mini');
    expect(links.weight).toBe(650 + 2 * 28); // once a chip is seen, the rest of the list flows too
    const theme = analyze(page(`<ul class="fb-chips">${'<li><a href="#">5782</a></li>'.repeat(12)}</ul>`), 'mini');
    expect(theme.weight).toBe(650 + 2 * 28); // a theme's own *-chips list flows like ms-chips
  });
  it('skips script, style and anything outside main', () => {
    const f = analyze(`<body><ul><li>nav</li></ul><main><script>"<li>x</li>"</script><style>li{}</style></main></body>`, 'archive');
    expect(f.weight).toBe(450);
  });
});

describe('rules', () => {
  it('R1 fires on a tall page with 3+ headings, not on a tall page without', () => {
    expect(rules(page(`<h2>a</h2><h2>b</h2><h2>c</h2><ol>${recs(60)}</ol>`))).toContain('R1');
    expect(rules(page(`<h2>a</h2><h2>b</h2><h2>c</h2><ol>${recs(40)}</ol>`))).not.toContain('R1'); // 1,890: under 2,400 since 2026-12-18
    expect(rules(page(`<ol>${recs(60)}</ol>`))).not.toContain('R1');
  });
  it('R2 hard ceiling, ordered pages and recordings', () => {
    expect(rules(page(`<ol>${recs(90)}</ol>`))).toContain('R2');
    const ordered = (grid: string) => `<body>${crumbs}<main data-long="ordered">${grid}<ol>${recs(90)}</ol></main></body>`;
    expect(rules(ordered('<nav data-sec-index data-grid="month"><ol><li><a href="#d-1">1</a></li></ol></nav>'))).not.toContain('R2');
    expect(rules(ordered(''))).toContain('R2');
    expect(rules(page(`<ol>${recs(40)}</ol>`), { recording: true })).toContain('R2');
  });
  const groups = (n: number, rows = 2, index = true) => {
    const secs = Array.from({ length: n }, (_, i) => `<details data-sec id="g-${i}"><summary><h2>G${i}</h2> <span class="n">${rows}</span></summary><ol>${recs(rows)}</ol></details>`).join('');
    const idx = index ? `<nav data-sec-index><ol>${Array.from({ length: n }, (_, i) => `<li><a href="#g-${i}">G${i}</a> <span class="n">${rows}</span></li>`).join('')}</ol></nav>` : '';
    return page(idx + secs);
  };
  it('R3 wants an index over 8 groups', () => {
    expect(rules(groups(9, 2, false))).toContain('R3');
    expect(rules(groups(9, 2, true))).not.toContain('R3');
    expect(rules(groups(8, 2, false))).not.toContain('R3');
  });
  it('R4 checks targets, ids, coverage and counts', () => {
    expect(rules(groups(9))).not.toContain('R4');
    const wrongCount = groups(9).replace('<a href="#g-3">G3</a> <span class="n">2</span>', '<a href="#g-3">G3</a> <span class="n">5</span>');
    expect(rules(wrongCount)).toContain('R4');
    const missing = groups(9).replace('<li><a href="#g-3">G3</a> <span class="n">2</span></li>', '');
    expect(rules(missing)).toContain('R4');
    const dangling = groups(9).replace('href="#g-3"', 'href="#g-nope"');
    expect(rules(dangling)).toContain('R4');
    const noId = groups(3, 2, false).replace('<details data-sec id="g-1">', '<details data-sec>');
    expect(rules(noId)).toContain('R4');
    const out = groups(9).replace('href="#g-3"', 'href="/elsewhere" data-sec-out');
    expect(pageRules(analyze(out, 'archive'), ctx({ exists: (u) => u !== '/elsewhere' })).map((h) => h.rule)).toContain('R4');
    // a grid cell carries its figure inside the link
    const grid = page(`<nav data-sec-index data-grid="month"><ol><li><a href="#d-01" aria-label="1">1<span class="n">2</span></a></li></ol></nav><details data-sec id="d-01"><summary><h2>1</h2></summary><ol>${recs(2)}</ol></details>`);
    expect(rules(grid)).not.toContain('R4');
    expect(rules(grid.replace('<span class="n">2</span>', '<span class="n">3</span>'))).toContain('R4');
  });
  it('R4 reads figures with thousands separators', () => {
    const f = analyze(page(`<nav data-sec-index><ol><li><a href="#g-a">A</a> <span class="n">1,205</span></li></ol></nav>`), 'archive');
    expect(f.entries).toEqual([{ href: '#g-a', count: 1205 }]);
  });
  it('R5 degenerate grouping and R6 nesting', () => {
    expect(rules(groups(12, 1))).toContain('R5');
    expect(rules(groups(12, 2))).not.toContain('R5');
    const deep = page('<details data-sec id="g-a"><summary>a</summary><details data-sec id="g-b"><summary>b</summary><details data-sec id="g-c"><summary>c</summary></details></details></details>');
    expect(rules(deep)).toContain('R6');
  });
  it('R7 breadcrumb present, labelled either way, and linking to real pages', () => {
    expect(rules(page('<p>x</p>', ''))).toContain('R7');
    expect(rules(page('<p>x</p>', ''), { home: true })).not.toContain('R7');
    expect(rules(page('<p>x</p>'))).not.toContain('R7');
    const labelled = '<nav class="crumbs" aria-labelledby="c-h"><span id="c-h">Breadcrumb</span><ol><li><a href="/">Home</a></li><li><span aria-current="page">Here</span></li></ol></nav>';
    expect(rules(page('<p>x</p>', labelled))).not.toContain('R7');
    expect(rules(page('<p>x</p>', '<nav aria-label="Breadcrumb"><ol><li aria-current="page">Here</li></ol></nav>'))).toContain('R7');
    expect(pageRules(analyze(page('<p>x</p>'), 'archive'), ctx({ exists: (u) => u !== '/' })).map((h) => h.rule)).toContain('R7');
  });
  it('R9 header nav must mark the section a page is under', () => {
    const head = (cur: string) => `<header><nav class="ms-nav" aria-label="Site"><ul><li><a href="/s/books/"${cur}>Books</a></li></ul></nav></header>`;
    const html = (cur: string) => `<body>${head(cur)}<main data-module="site:x">${crumbs}<p>x</p></main></body>`;
    expect(rules(html(''), { site: 'mini', url: '/s/books/one/' })).toContain('R9');
    expect(rules(html(' aria-current="true"'), { site: 'mini', url: '/s/books/one/' })).not.toContain('R9');
    expect(rules(html(''), { site: 'mini', url: '/s/other/' })).not.toContain('R9');
  });
});

describe('build helpers', () => {
  it('maps files to URLs and URLs to files', () => {
    expect(urlOf('index.html')).toBe('/');
    expect(urlOf('series/12.html')).toBe('/series/12');
    expect(urlOf('tanya/a/index.html')).toBe('/tanya/a/');
    const ex = makeExists(new Set(['index.html', 'series.html', 'tanya/a/index.html']));
    expect([ex('/'), ex('/series'), ex('/tanya/a/'), ex('/tanya/a'), ex('/tanya/')]).toEqual([true, true, true, true, false]);
  });
  it('baseline: rises are reported and lowering never raises', () => {
    const f = (rule: Failure['rule'], site: string, n: number): Failure[] => Array.from({ length: n }, (_, i) => ({ rule, site, family: 'f', page: `/${i}`, why: '' }));
    const base = tally([...f('R1', 'archive', 3), ...f('R7', 'mini/a', 2)]);
    const now = tally([...f('R1', 'archive', 4), ...f('R7', 'mini/a', 1)]);
    expect(rises(now, base)).toEqual([{ rule: 'R1', site: 'archive', family: 'f', was: 3, now: 4 }]);
    expect(lower(base, now, () => true)).toEqual({ R1: { archive: { f: 3 } }, R7: { 'mini/a': { f: 1 } } });
    // a site that was not scanned keeps its cells
    expect(lower(base, {}, (s) => s === 'archive')).toEqual({ R7: { 'mini/a': { f: 2 } } });
  });
  it('parses --archive, --mini and --only', () => {
    const a = parseArgs(['--mini', '/tmp/out', '--only', 'mini']);
    expect(a.archive).toBeNull();
    expect(a.mini).toBe('/tmp/out');
    expect(parseArgs(['--archive=/a']).archive).toBe('/a');
  });
});
