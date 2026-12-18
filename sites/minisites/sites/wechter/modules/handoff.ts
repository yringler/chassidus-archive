/**
 * Hand-off to the likkutei-torah site (owner, 2026-12-17: his Torah Or / Likkutei Torah classes belong
 * there; likkutei-torah replan decision 5). One page per sefer, in place of this site's own table of
 * contents and section pages: the sefer's parts and sections in that site's order, each section he
 * taught with his count and a link to that section's page there (the link says how many classes it
 * opens: every teacher's), then links to that site's table of contents and to his own run there.
 *
 * Every row is reached: a row the other site places in this sefer is on its maamar or section page
 * there (linked from here through the section). A row of the work that the other site does not place
 * in this sefer (not in its selection, or in its `more/` page, or only in the other sefer) is listed
 * here, at the end, so it stays on this site.
 *
 * The other site's placement is its own code (`likkutei-torah/modules/sefer.ts`) run over its own
 * selection (its site.json `select`), so the counts here are the ones its pages show.
 *
 * path: /torah-or/, /likkutei-torah/
 * params: { site: "likkutei-torah", sefer: "torah-or" | "lt", work: "work:torah_or" | …,
 *           links?: [{href, label:{he,en}}] (site paths, after the hand-off links) }
 */
import { join } from 'node:path';
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, SiteCtx, type ModuleDef } from '../../../build/context';
import { readSite } from '../../../build/generate';
import { SITES_DIR } from '../../../build/paths';
import { select } from '../../../build/select';
import { num } from '../../../framework/shared/format';
import { need, secId, sections, type Sec } from '../../../framework/modules/util';
import { allSefarim, secName, sectionHref, sefer, seferPosition, teacherHref, type SectionAt, type SeferAt } from '../../likkutei-torah/modules/sefer';
import { oneTeacher, params } from './lib';

/** The other site's context: its site.json, its selection over the same data, its base path. */
export function otherSite(ctx: SiteCtx, slug: string): SiteCtx {
  return ctx.cache(`wx:other:${slug}`, () => {
    const dir = join(SITES_DIR, slug);
    const site = readSite(dir);
    const rows = select(ctx.model.rows, site.select, ctx.env);
    return new SiteCtx(site, ctx.model, rows, ctx.env, [], site.routes, { contentDir: join(dir, 'content') });
  });
}

/** Row id → the section of `sf` the other site places it in. */
function placedIn(sf: SeferAt): Map<string, SectionAt> {
  const m = new Map<string, SectionAt>();
  for (const at of sf.sections) for (const r of at.rows) m.set(r.id, at);
  return m;
}

/** His rows the other site places anywhere (its teacher page's count: `/teachers/:speaker/`). */
export function heldThere(ctx: SiteCtx, slug: string): RecordingDetail[] {
  const lt = otherSite(ctx, slug);
  const pos = seferPosition(lt);
  return ctx.rows.filter((r) => pos.has(r.id));
}

/**
 * The other site's section pages that hold these rows (their placement there), in its order: for the
 * `/parsha/:n/` groups, which link the sefer's section where this site no longer has one.
 */
export function sectionLinks(ctx: SiteCtx, slug: string, rows: RecordingDetail[]): { href: string; label: string; n: number }[] {
  const lt = otherSite(ctx, slug);
  const pos = seferPosition(lt);
  const sfs = allSefarim(lt);
  const seen = new Map<string, { href: string; label: string; n: number; o: number }>();
  for (const r of rows) {
    const x = pos.get(r.id);
    const sf = x ? sfs[x.s] : undefined;
    if (!x || !sf) continue;
    const href = sectionHref(lt, sf.def.key, x.at.def);
    if (!seen.has(href)) seen.set(href, { href, label: `${secName(x.at.def)} · ${lt.b(sf.def.name)}`, n: x.at.rows.length, o: x.s * 1000 + x.sec });
  }
  return [...seen.values()].sort((a, b) => a.o - b.o).map(({ href, label, n }) => ({ href, label, n }));
}

const bil = (en: string, he: string) => `<span class="ui-en">${en}</span><span class="ui-he" lang="he" dir="rtl">${he}</span>`;

const handoff: ModuleDef = {
  name: 'site:handoff',
  pages(route, ctx) {
    const p = params(route);
    const lt = otherSite(ctx, need(p, 'site', 'site:handoff'));
    const sf = sefer(lt, need(p, 'sefer', 'site:handoff'));
    return [{ path: route.path, vars: {}, title: route.title ?? sf.def.name }];
  },
  render(_page, route, ctx) {
    const p = params(route);
    const slug = need(p, 'site', 'site:handoff');
    const work = need(p, 'work', 'site:handoff');
    const lt = otherSite(ctx, slug);
    const sf = sefer(lt, need(p, 'sefer', 'site:handoff'));
    const mine = ctx.rows.filter((r) => r.work.includes(work));
    const where = placedIn(sf);
    const here = mine.filter((r) => where.has(r.id));
    const left = mine.filter((r) => !where.has(r.id));
    const held = heldThere(ctx, slug);
    const sp = (ctx.site.select as { all?: { speaker?: number }[]; speaker?: number }).speaker ?? (ctx.site.select as { all?: { speaker?: number }[] }).all?.find((e) => typeof e.speaker === 'number')?.speaker;
    const siteName = lt.b(lt.site.name);
    const tocHref = `${lt.base}/${sf.def.key}/`;
    const intro = `<p class="ms-intro">${bil(
      `${esc(sf.def.name.en)}, maamar by maamar with every teacher's classes, is on the <a href="${esc(`${lt.base}/`)}">${esc(lt.site.name.en)}</a> site. His ${num(here.length)} classes on it are there, each on its maamar under his name. Below are the sections he taught, each with his count and a link to that section's page there.`,
      `${esc(sf.def.name.he)}, מאמר אחר מאמר עם שיעורי כל המגידים, נמצא באתר <a href="${esc(`${lt.base}/`)}">${esc(lt.site.name.he)}</a>. ${num(here.length)} שיעוריו עליו נמצאים שם, כל אחד במאמר שלו תחת שמו. כאן: הפרשיות שלמד, עם מספר שיעוריו בכל אחת וקישור לדף הפרשה שם.`,
    )}</p>`;
    const links: string[] = [
      `<a class="ry-back" href="${esc(tocHref)}">${bil(`${esc(sf.def.name.en)}: the table of contents there, every teacher (${num(sf.rows.length)})`, `${esc(sf.def.name.he)}: תוכן העניינים שם, כל המגידים (${num(sf.rows.length)})`)} <span class="ry-arr" aria-hidden="true">→</span></a>`,
    ];
    if (sp !== undefined && held.length) links.push(`<a class="ry-back" href="${esc(teacherHref(lt, sp))}">${bil(`His ${num(held.length)} classes on Torah Or and Likkutei Torah there, in the printed order`, `${num(held.length)} שיעוריו על תורה אור ולקוטי תורה שם, כסדר הספר`)} <span class="ry-arr" aria-hidden="true">→</span></a>`);
    for (const l of (Array.isArray(p['links']) ? p['links'] : []) as { href: string; label: Bilingual }[]) links.push(`<a class="ry-back" href="${esc(ctx.base + l.href)}">${ctx.b(l.label)} <span class="ry-arr" aria-hidden="true">→</span></a>`);
    const parts: Sec[] = sf.def.parts.map((part, pi): Sec => {
      const secs = sf.sections.filter((s) => s.part === pi).map((s) => ({ s, n: here.filter((r) => where.get(r.id) === s).length })).filter((x) => x.n);
      const items = secs.map(({ s, n }) => `<li class="wx-ho"><span class="wx-ho-t">${secName(s.def)}</span> <span class="wx-ho-his">${bil(`his ${num(n)}`, `שלו ${num(n)}`)}</span> <a href="${esc(sectionHref(lt, sf.def.key, s.def))}">${bil(`every teacher, by maamar: ${num(s.rows.length)}`, `כל המגידים, לפי מאמר: ${num(s.rows.length)}`)} →</a></li>`).join('');
      const count = secs.reduce((k, x) => k + x.n, 0);
      return { id: secId('p-', String(pi + 1)), label: lt.b(part.name), count, body: count ? `<ul class="wx-handoff">${items}</ul>` : '' };
    }).filter((x) => x.count);
    const rest = left.length
      ? `<section class="wx-ho-left"><h2>${bil('Not in this sefer\'s sections there', 'אינם בפרשיות הספר שם')} <span class="ms-n">${num(left.length)}</span></h2><p class="ms-note">${bil(
        `Classes of his on ${esc(sf.def.name.en)} that the ${esc(lt.site.name.en)} site does not place in a section of this sefer (the data gives them no section or maamar there), so they are listed here.`,
        `שיעוריו על ${esc(sf.def.name.he)} שאתר ${esc(lt.site.name.he)} אינו משייך לפרשה בספר זה (בנתונים אין להם פרשה או מאמר שם), ולכן הם כאן.`,
      )}</p><div data-ms-queue>${ctx.list(left)}</div></section>`
      : '';
    const sub = `${ctx.statsHtml(mine)} <span class="ms-sep" aria-hidden="true">·</span> ${bil('on', 'באתר')} ${siteName}`;
    return oneTeacher(ctx, `${pageHead(ctx, ctx.b(route.title ?? sf.def.name), sub)}${intro}<p class="ms-sec-links">${links.join(' ')}</p>${sections(ctx, parts, { index: 'auto' })}${rest}`);
  },
};
export default handoff;
