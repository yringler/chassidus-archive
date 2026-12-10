// O2: results_count (page 1 only) of the site's own query for every taxonomy term: all terms of
// oz_presenter, oz_litwork, oz_topic and oz_lang in data/taxonomy/terms.json, plus the oz_subject
// ids that occur in raw/ajax/enum_oz_presenter.json. Same in-page request as pw_enum.js.
// Resumable checkpoint: work/raw/ajax/term_counts.json {"<tax>:<id>": {tax,id,name,results_count,order}}.
//   node pw_term_counts.js [--max-minutes 100]
// Exit: 0 done, 10 stopped at --max-minutes, 3 stop guard abort.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const otzer = path.join(__dirname, '..');
const work = path.join(otzer, 'work');
const outf = path.join(work, 'raw', 'ajax', 'term_counts.json');
const logf = path.join(work, 'state', 'o2-terms.log');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const SLEEP = 1500, BACKOFFS = [30, 60, 120, 240, 480];
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const deadline = Date.now() + parseFloat(arg('--max-minutes', '100')) * 60000;
fs.mkdirSync(path.dirname(outf), { recursive: true });
fs.mkdirSync(path.dirname(logf), { recursive: true });
const log = m => { const l = new Date().toISOString() + ' ' + m; console.log(l); fs.appendFileSync(logf, l + '\n'); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const T = JSON.parse(fs.readFileSync(path.join(otzer, 'data', 'taxonomy', 'terms.json'), 'utf8'));
const E = JSON.parse(fs.readFileSync(path.join(otzer, 'raw', 'ajax', 'enum_oz_presenter.json'), 'utf8'));
const terms = [];
for (const tax of ['oz_presenter', 'oz_lang', 'oz_litwork', 'oz_topic']) for (const t of T[tax]) terms.push({ tax, id: +t.id, name: t.name });
const subj = {};
for (const rec of Object.values(E)) for (const it of Object.values(rec.items))
  for (const [id, v] of Object.entries(it.oz_subject || {})) subj[id] = Object.values(v)[0];
for (const [id, name] of Object.entries(subj)) terms.push({ tax: 'oz_subject', id: +id, name });
let out = fs.existsSync(outf) ? JSON.parse(fs.readFileSync(outf, 'utf8')) : {};
let requests = 0, backoffs = 0;

(async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ userAgent: UA })).newPage();
  const open = async () => { requests++; await page.goto('https://otzerhachassidus.com/play/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await page.waitForTimeout(3000); };
  await open();
  let code = 0;
  try {
    for (const t of terms) {
      const key = `${t.tax}:${t.id}`;
      if (out[key]) continue;
      if (Date.now() > deadline) { code = 10; break; }
      for (;;) {
        requests++;
        const r = await page.evaluate(async ([tax, id]) => {
          const fd = new URLSearchParams(); fd.append('action', 'oz_play_query'); fd.append('p', 1); fd.append(`filters[${tax}][]`, id);
          try { const res = await fetch('/wp-admin/admin-ajax.php', { method: 'POST', body: fd, credentials: 'include' }); return { status: res.status, text: await res.text() }; }
          catch (e) { return { status: -1, text: String(e) }; }
        }, [t.tax, t.id]);
        await sleep(SLEEP);
        let j = null; try { j = JSON.parse(r.text); } catch (e) {}
        if (r.status === 200 && j && typeof j === 'object') {
          out[key] = { tax: t.tax, id: t.id, name: t.name, results_count: j.results_count ?? null, order: j.order || [] };
          break;
        }
        const gate = /checking your browser|cf-chl|just a moment/i.test(r.text.slice(0, 3000));
        const reason = `HTTP ${r.status}${gate ? ' gate/challenge' : ''} for ${key}: ${r.text.slice(0, 120)}`;
        if (backoffs >= BACKOFFS.length) throw new Error('ABORT stop guard: ' + reason);
        log(`BACKOFF ${backoffs + 1}/${BACKOFFS.length} ${BACKOFFS[backoffs]}s: ${reason}`);
        await sleep(BACKOFFS[backoffs++] * 1000);
        if (gate) await open();
      }
      fs.writeFileSync(outf, JSON.stringify(out));
      if (Object.keys(out).length % 50 === 0) log(`${Object.keys(out).length}/${terms.length}`);
    }
  } catch (e) { log(String(e)); code = 3; }
  log(`${code === 0 ? 'DONE' : code === 10 ? 'STOPPED max-minutes' : 'ABORT'} o2-terms: ${Object.keys(out).length}/${terms.length} terms, requests ${requests}`);
  fs.appendFileSync(path.join(work, 'state', 'requests.log'), `${new Date().toISOString()} o2-terms otzerhachassidus.com=${requests}\n`);
  await b.close();
  process.exit(code);
})();
