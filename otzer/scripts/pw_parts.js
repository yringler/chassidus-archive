// O1: list the parts of every multi-part class via the site's own parts query (same request as
// expanding a class on /play/): POST admin-ajax.php action=oz_play_query&parts=<shiur_id>[&p=<n>].
// Runs inside a real browser page because admin-ajax is behind a JavaScript cookie gate.
// Resumable: checkpoint work/raw/ajax/parts.json; classes marked done are skipped.
//   node pw_parts.js [--ids 1,2,3] [--max-minutes 100] [--probe]
// Exit: 0 done, 10 stopped at --max-minutes, 3 stop guard abort.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const otzer = path.join(__dirname, '..');                // otzer/
const work = path.join(otzer, 'work');
const enumf = path.join(otzer, 'raw', 'ajax', 'enum_oz_presenter.json');
const outf = path.join(work, 'raw', 'ajax', 'parts.json');
const logf = path.join(work, 'state', 'o1.log');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const SLEEP = 1500, BACKOFFS = [30, 60, 120, 240, 480];
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const maxMin = parseFloat(arg('--max-minutes', '100'));
const probe = process.argv.includes('--probe');
const deadline = Date.now() + maxMin * 60000;
fs.mkdirSync(path.dirname(outf), { recursive: true });
fs.mkdirSync(path.dirname(logf), { recursive: true });
const log = m => { const l = new Date().toISOString() + ' ' + m; console.log(l); fs.appendFileSync(logf, l + '\n'); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// classes come from the speaker walk plus, when present, the language walk (it adds classes with no speaker)
const want = {};
for (const f of [enumf, path.join(otzer, 'raw', 'ajax', 'enum_oz_lang.json')]) if (fs.existsSync(f)) for (const rec of Object.values(JSON.parse(fs.readFileSync(f, 'utf8')))) for (const [id, it] of Object.entries(rec.items)) if ((it.parts || 1) > 1) want[id] = it.parts;
let ids = arg('--ids') ? arg('--ids').split(',') : Object.keys(want).sort((a, b) => a - b);
let out = fs.existsSync(outf) ? JSON.parse(fs.readFileSync(outf, 'utf8')) : {};
let requests = 0, backoffs = 0;

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ userAgent: UA });
  const page = await ctx.newPage();
  const open = async () => { await page.goto('https://otzerhachassidus.com/play/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await page.waitForTimeout(3000); requests++; };
  await open();
  const q = async (id, p) => {
    for (;;) {
      requests++;
      const r = await page.evaluate(async ([id, p]) => {
        const fd = new URLSearchParams(); fd.append('action', 'oz_play_query'); fd.append('parts', id);
        if (p !== null) fd.append('p', p);
        try {
          const res = await fetch('/wp-admin/admin-ajax.php', { method: 'POST', body: fd, credentials: 'include' });
          return { status: res.status, text: await res.text() };
        } catch (e) { return { status: -1, text: String(e) }; }
      }, [id, p]);
      await sleep(SLEEP);
      let j = null; try { j = JSON.parse(r.text); } catch (e) {}
      const gate = /checking your browser|cf-chl|just a moment/i.test(r.text.slice(0, 3000));
      if (r.status === 200 && j && typeof j === 'object') return j;
      if (r.status === 200 && r.text.trim() === '0') return { results: {}, order: [], results_count: 0, raw0: true };
      const reason = `HTTP ${r.status}${gate ? ' gate/challenge' : ''} for ${id} p=${p}: ${r.text.slice(0, 120)}`;
      if (backoffs >= BACKOFFS.length) throw new Error('ABORT stop guard: ' + reason);
      log(`BACKOFF ${backoffs + 1}/${BACKOFFS.length} ${BACKOFFS[backoffs]}s: ${reason}`);
      await sleep(BACKOFFS[backoffs++] * 1000);
      if (gate) await open();
    }
  };
  let code = 0;
  try {
    for (const id of ids) {
      if (out[id] && out[id].done) continue;
      if (Date.now() > deadline) { code = 10; break; }
      const parts = want[id] || null;
      if (probe) {
        const r0 = await q(id, null), r1 = await q(id, 1), r2 = await q(id, 2);
        const s = j => ({ count: j.results_count, order: j.order, keys: Object.keys(j.results || {}).length, sample: Object.values(j.results || {})[0] });
        log('PROBE ' + id + ' parts=' + parts + ' ' + JSON.stringify({ nop: s(r0), p1: s(r1), p2: s(r2) }).slice(0, 3000));
        continue;
      }
      // the site sends no page for the parts query; page on with p=2.. while the count is short
      const rec = { id: +id, parts, results_count: null, order: [], items: {}, pages: 0, done: false };
      let last = null;
      for (let p = 1; p <= 20; p++) {
        const j = await q(id, p === 1 ? null : p);
        rec.pages = p; rec.results_count = j.results_count;
        const ord = (j.order || []).filter(x => !rec.order.includes(x));
        const key = JSON.stringify(j.order || []);
        if (ord.length === 0 || key === last) break;
        last = key;
        for (const x of ord) { rec.order.push(x); if (j.results && j.results[x]) rec.items[x] = j.results[x]; }
        if (rec.order.length >= (j.results_count || 0) || (parts && rec.order.length >= parts - 1)) break;
      }
      rec.done = true; out[id] = rec;
      fs.writeFileSync(outf, JSON.stringify(out));
      log(`${id} parts=${parts} results_count=${rec.results_count} got=${rec.order.length} pages=${rec.pages}`);
    }
  } catch (e) { log(String(e)); code = 3; }
  const n = Object.values(out).filter(r => r.done).length;
  log(`${code === 0 ? 'DONE' : code === 10 ? 'STOPPED max-minutes' : 'ABORT'} o1: ${n}/${ids.length} classes, requests ${requests}`);
  fs.appendFileSync(path.join(work, 'state', 'requests.log'), `${new Date().toISOString()} o1 otzerhachassidus.com=${requests}\n`);
  await b.close();
  process.exit(code);
})();
