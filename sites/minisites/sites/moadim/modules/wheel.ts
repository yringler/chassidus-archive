/**
 * The year wheel (moadim.md "Distinctive features"): an SVG drawn at build time.
 * Tishrei at the top, months clockwise as coloured sectors (each links to its month page),
 * every occasion page a dot sized by its hours, named seasons as arcs on the inner track,
 * and a hand at the build's date. Positions are Hebrew dates in the current Hebrew year
 * (hebcal), so a leap year has thirteen sectors.
 */
import { HDate, Locale, gematriya } from '@hebcal/core';
import { esc, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { hdOf, hdate, isDaySid, mmOf, monthLabel, monthNameEn, monthsOfYear, occurrence, pages, todayIso, type Occ } from './lib';

const R1 = 300;
const R0 = 252;
const TRACKS = [226, 194, 162];
const ARCS = [134, 118];

const f = (n: number) => (Math.round(n * 10) / 10).toString();
const pt = (r: number, a: number): [number, number] => [r * Math.cos(a), r * Math.sin(a)];

function sector(a0: number, a1: number, r0: number, r1: number): string {
  const big = a1 - a0 > Math.PI ? 1 : 0;
  const [x0, y0] = pt(r1, a0);
  const [x1, y1] = pt(r1, a1);
  const [x2, y2] = pt(r0, a1);
  const [x3, y3] = pt(r0, a0);
  return `M${f(x0)} ${f(y0)}A${r1} ${r1} 0 ${big} 1 ${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}A${r0} ${r0} 0 ${big} 0 ${f(x3)} ${f(y3)}Z`;
}

function arc(a0: number, a1: number, r: number): string {
  const big = a1 - a0 > Math.PI ? 1 : 0;
  const [x0, y0] = pt(r, a0);
  const [x1, y1] = pt(r, a1);
  return `M${f(x0)} ${f(y0)}A${r} ${r} 0 ${big} 1 ${f(x1)} ${f(y1)}`;
}

/** Bilingual SVG text: two <text> elements, the stylesheet shows one. The Hebrew one runs right to
 * left, so its start is its right end: the anchor is mirrored to keep it on the same side. */
function text(x: number, y: number, en: string, he: string, cls: string, anchor = 'middle', style = ''): string {
  const c = cls ? `${cls} ` : '';
  const st = style ? ` style="${style}"` : '';
  return `<text class="${c}ui-en" x="${f(x)}" y="${f(y)}" text-anchor="${anchor}" dominant-baseline="middle"${st}>${esc(en)}</text><text class="${c}ui-he" x="${f(x)}" y="${f(y)}" text-anchor="${anchor === 'start' ? 'end' : anchor === 'end' ? 'start' : anchor}" dominant-baseline="middle" direction="rtl" unicode-bidi="isolate"${st}>${esc(he)}</text>`;
}

export function wheelSvg(ctx: SiteCtx): string {
  const iso = todayIso(ctx);
  const today = hdOf(iso);
  const y = today.getFullYear();
  const start = new HDate(1, 7, y).abs();
  const len = HDate.daysInYear(y);
  /** Angle of a day of year `y` (abs day number), Tishrei 1 at the top. */
  const ang = (abs: number) => ((abs - start) / len) * 2 * Math.PI - Math.PI / 2;
  /** Position of the data's (MM, DD) in this year: 30th of a short month → its last day. */
  const absOf = (mm: string, dd: number): number => {
    for (let d = dd; d >= 1; d--) {
      const hd = hdate(mm, d, y) ?? (mm === '13' ? hdate('06', d, y) : null);
      if (hd) return hd.abs();
    }
    return start;
  };
  const absOfIso = (d: string) => {
    const hd = hdOf(d);
    return absOf(mmOf(hd), hd.getDate());
  };

  const out: string[] = [];
  // Month sectors.
  for (const mm of monthsOfYear(y)) {
    const a = absOf(mm, 1);
    const hm = hdate(mm, 1, y) as HDate;
    const n = HDate.daysInMonth(hm.getMonth(), y);
    const a0 = ang(a);
    const a1 = ang(a + n);
    const mid = (a0 + a1) / 2;
    const [lx, ly] = pt((R0 + R1) / 2, mid);
    const lab = monthLabel(ctx, mm, y);
    const now = mmOf(today) === mm ? ' is-now' : '';
    out.push(`<a class="mo-w-month${now}" href="${esc(`${ctx.base}/month/${mm}/`)}" aria-label="${esc(lab.en)}"><title>${esc(lab.en)} · ${esc(lab.he)}</title><path class="mo-w-sector" d="${sector(a0 + 0.004, a1 - 0.004, R0, R1)}" style="fill:var(--ms-month-${mm})"/>${text(lx, ly, lab.en, lab.he, '', 'middle', `fill:var(--ms-month-on-${mm})`)}</a>`);
  }
  // Tracks.
  out.push(`<circle class="mo-w-face" r="${R0 - 6}"/>`);
  for (const r of [...TRACKS, ...ARCS]) out.push(`<circle class="mo-w-track" r="${r}"/>`);

  // Occasions: dots for days, arcs for seasons (each run of a named sid in the coming year).
  const ps = pages(ctx);
  const maxH = Math.max(1, ...ps.map((o) => o.hours));
  const placed: { r: number; a: number; s: number }[] = [];
  const dots: string[] = [];
  const arcs: string[] = [];
  const arcPlaced: { r: number; a0: number; a1: number }[] = [];
  const top = new Set([...ps].sort((a, b) => b.hours - a.hours).slice(0, 10).map((o) => o.sid));
  const labels: string[] = [];
  const labelAt: number[] = [];
  const cands: { o: Occ; a: number }[] = [];
  const dot = (o: Occ, a: number) => {
    const s = 5 + 13 * Math.sqrt(o.hours / maxH);
    let r = TRACKS[TRACKS.length - 1] as number;
    for (const t of TRACKS) {
      if (placed.every((p) => p.r !== t || Math.abs(Math.atan2(Math.sin(p.a - a), Math.cos(p.a - a))) * t > p.s + s + 2)) {
        r = t;
        break;
      }
    }
    placed.push({ r, a, s });
    const [x, yy] = pt(r, a);
    const tip = `${o.label.en} · ${o.label.he} · ${num(o.rows.length)} recordings`;
    dots.push(`<a class="mo-w-dot" href="${esc(`${ctx.base}/${o.key}/`)}" aria-label="${esc(`${o.label.en}, ${num(o.rows.length)} recordings`)}"><title>${esc(tip)}</title><circle cx="${f(x)}" cy="${f(yy)}" r="${f(s)}" style="fill:var(--ms-month-${o.month ?? '01'})"/></a>`);
    if (top.has(o.sid)) cands.push({ o, a });
  };
  const horizon = (() => {
    const d = new Date(`${iso}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + len);
    return d.toISOString().slice(0, 10);
  })();
  for (const o of ps) {
    if (isDaySid(o.sid)) {
      const m = /^cal:(\d\d)-(\d\d)$/.exec(o.sid) as RegExpExecArray;
      dot(o, ang(absOf(m[1] as string, Number(m[2]))));
      continue;
    }
    // A named occasion: every run in the coming year, mapped onto this year's wheel.
    const runs: { from: string; to: string }[] = [];
    let w = occurrence(ctx, o.sid, iso);
    while (w && w.from < horizon && runs.length < 4) {
      runs.push(w);
      const next = new Date(`${w.to}T12:00:00Z`);
      next.setUTCDate(next.getUTCDate() + 1);
      w = occurrence(ctx, o.sid, next.toISOString().slice(0, 10));
    }
    for (const run of runs) {
      const a0 = ang(absOfIso(run.from));
      const a1 = ang(absOfIso(run.to) + 1);
      if (run.from === run.to || a1 - a0 < 0.03) {
        dot(o, (a0 + a1) / 2);
        continue;
      }
      let r = ARCS[ARCS.length - 1] as number;
      for (const t of ARCS) {
        if (arcPlaced.every((p) => p.r !== t || p.a1 < a0 - 0.02 || p.a0 > a1 + 0.02)) {
          r = t;
          break;
        }
      }
      arcPlaced.push({ r, a0, a1 });
      arcs.push(`<a class="mo-w-period" href="${esc(`${ctx.base}/${o.key}/`)}" aria-label="${esc(`${o.label.en}, ${num(o.rows.length)} recordings`)}"><title>${esc(`${o.label.en} · ${o.label.he} · ${num(o.rows.length)} recordings`)}</title><path d="${arc(a0, a1, r)}" style="stroke:var(--ms-month-${mmOf(hdOf(run.from))})"/></a>`);
    }
  }
  out.push(...arcs, ...dots);
  // Names of the largest occasions outside the ring, the larger first where two would touch.
  for (const { o, a } of cands.sort((x, y) => y.o.hours - x.o.hours)) {
    if (labelAt.some((x) => Math.abs(Math.atan2(Math.sin(x - a), Math.cos(x - a))) < 0.16)) continue;
    labelAt.push(a);
    const [tx, ty] = pt(R1 + 16, a);
    const anchor = Math.abs(tx) < 30 ? 'middle' : tx > 0 ? 'start' : 'end';
    labels.push(text(tx, ty, o.label.en, o.label.he, 'mo-w-label', anchor));
  }

  // The hand at today, and the date in the centre.
  const ha = ang(today.abs() + 0.5);
  const [hx, hy] = pt(R1 + 4, ha);
  out.push(`<g class="mo-w-hand" aria-hidden="true"><line x1="0" y1="0" x2="${f(hx)}" y2="${f(hy)}"/><circle r="5"/><circle cx="${f(hx)}" cy="${f(hy)}" r="4"/></g>`);
  const dayEn = `${today.getDate()} ${monthNameEn(today)}`;
  // The day and month, and the year, from the date's parts (as the luach's `dm`), never from a rendered string.
  const dayHe = `${gematriya(today.getDate())} ${Locale.gettext(today.getMonthName(), 'he-x-NoNikud')}`;
  out.push(`<circle class="mo-w-face" r="96" style="stroke:none"/>`);
  out.push(text(0, -12, dayEn, dayHe, 'mo-w-center-t'));
  out.push(text(0, 22, String(y), gematriya(y), 'mo-w-center-s'));
  out.push(...labels);

  const view = 'viewBox="-410 -340 820 680"';
  return `<svg ${view} role="group" aria-label="${esc(`The year ${y}: months and occasions`)}" xmlns="http://www.w3.org/2000/svg">${out.join('')}</svg>`;
}
