/**
 * `/m/:unit/`: one maamar-course (a class of `units.json` with two or more of the site's rows).
 * The ד"ה as the title, its parts in class order with progress and play-all, the text beside them
 * ("learn inside": `Unit.pdf`, with `courtesy`), the sefer page it sits on, the other teachers on
 * the maamar (sister site `maamarim`), and the neighbouring classes of the same sefer.
 * params: none.
 */
import type { RecordingDetail } from '@tlt/data/types';
import { bi, esc, pageHead, type Crumb, type ModuleDef, type SiteCtx } from '../../../build/context';
import { subjectAids } from '../../../framework/modules/aids';
import { siblings } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { classes, classHref, dt, leaf, groupPiece, groupPlain, groupTitle, othersLink, partsHtml, partX, pdfLink, SEP, unitOf, whenHtml, type MGroup } from './lib';

interface UnitPage { uid: number; rows: RecordingDetail[] }

/** The site's list route whose rows hold this class: its href with the class's fragment. */
function homeOf(ctx: SiteCtx, rows: RecordingDetail[]): { href: string; title: string } | null {
  const first = rows[0];
  if (!first) return null;
  const h = first.hemshech?.hemshech;
  if (h) {
    const href = ctx.href('site:hemshech', () => true, { key: h });
    const s = first.work[0];
    if (href) return { href, title: s ? ctx.subjectHtml(s) : '' };
  }
  for (const r of ctx.routes) {
    if (r.module !== 'site:sefer' || r.path.includes(':') || !r.title) continue;
    const p = (r.params ?? {}) as Record<string, unknown>;
    if (ctx.filter(rows, p['where']).length === rows.length) return { href: ctx.base + r.path, title: ctx.b(r.title) };
  }
  return null;
}

/** Breadcrumb: the site home, the folders above the class's list page that are pages, and that page. */
function trailOf(ctx: SiteCtx, rows: RecordingDetail[]): Crumb[] {
  const out: Crumb[] = [{ href: `${ctx.base}/`, label: ctx.b(ctx.site.name) }];
  const home = homeOf(ctx, rows);
  if (!home) return out;
  const rel = home.href.slice(ctx.base.length);
  const segs = rel.split('/').filter(Boolean);
  for (let i = 1; i < segs.length; i++) {
    const path = `/${segs.slice(0, i).join('/')}/`;
    const r = ctx.routes.find((x) => x.path === path && x.title);
    if (r?.title) out.push({ href: ctx.base + path, label: ctx.b(r.title) });
  }
  out.push({ href: home.href, label: home.title });
  return out;
}

/** Sibling classes: the classes of the same sefer (most specific `work`), in sefer order. */
function siblingsOf(ctx: SiteCtx, uid: number): number[] {
  const cl = classes(ctx);
  const rows = cl.byUid.get(uid) ?? [];
  const key = (rs: RecordingDetail[]) => JSON.stringify(rs[0]?.work ?? []) + (rs[0]?.genre.includes('genre:farbrengen') ? 'f' : '');
  const k = key(rows);
  const same = [...cl.byUid.entries()].filter(([, rs]) => key(rs) === k);
  const firstO = (rs: RecordingDetail[]) => Math.min(...rs.map((r) => r.o));
  return same.sort((a, b) => firstO(a[1]) - firstO(b[1])).map(([u]) => u);
}

const unit: ModuleDef = {
  name: 'site:unit',
  pages(route, ctx) {
    return [...classes(ctx).byUid.entries()].map(([uid, rows]) => {
      const g: MGroup = { id: `m-${uid}`, kind: 'unit', uid, piece: null, rows };
      const t = groupPlain(ctx, g);
      return { path: route.path.replace(':unit', String(uid)), vars: { unit: String(uid) }, title: { he: t, en: t }, trail: trailOf(ctx, rows), data: { uid, rows } satisfies UnitPage };
    });
  },
  render(page, _route, ctx) {
    const d = page.data as UnitPage;
    const u = unitOf(ctx, d.uid);
    const g: MGroup = { id: `m-${d.uid}`, kind: 'unit', uid: d.uid, piece: null, rows: d.rows };
    const piece = groupPiece(g);
    const home = homeOf(ctx, d.rows);
    const work = leaf(ctx, d.rows[0]?.work ?? []);
    const sefer = work ? ctx.subjectHtml(work) : '';
    const sub = [sefer, whenHtml(ctx, d.rows), partsHtml(ctx, d.rows)].filter(Boolean).join(SEP);
    const head = pageHead(ctx, groupTitle(ctx, g), sub);
    const ids = ctx.shard(`unit-${d.uid}`, d.rows.map((r) => r.id));
    const progress = `<div class="ms-progress" data-ms-progress data-ms-ids="${esc(ids)}"><progress max="${d.rows.length}" value="0"></progress><span class="ms-progress-t" aria-live="polite"><span data-ms-heard>0</span> / ${num(d.rows.length)} ${ctx.t('heard')}</span></div>`;
    const list = ctx.list(d.rows, { x: (_r, i) => partX(i + 1), cls: 'of-parts of-parts-big' });
    const pdf = pdfLink(ctx, d.uid, true);
    const courtesy = u?.courtesy ? `<p class="of-courtesy">${bi('Text courtesy of', 'הטקסט באדיבות')} ${u.courtesy_url ? `<a href="${esc(u.courtesy_url)}" rel="noopener">${dt(u.courtesy)}</a>` : dt(u.courtesy)}</p>` : '';
    const others = othersLink(ctx, piece);
    const back = home ? `<a class="of-back" href="${esc(`${home.href}#m-${d.uid}`)}">${bi('Back to', 'חזרה אל')} ${home.title}</a>` : '';
    const side = pdf || others || back
      ? `<aside class="of-side">${pdf ? `<div class="of-inside">${pdf}${courtesy}<p class="of-inside-why">${bi('Open the maamar beside the player and learn along with him.', 'פתחו את המאמר ליד הנגן ולמדו יחד איתו.')}</p></div>` : ''}${others ? `<p>${others}</p>` : ''}${back ? `<p>${back}</p>` : ''}</aside>`
      : '';
    const sib = siblingsOf(ctx, d.uid);
    const at = sib.indexOf(d.uid);
    const link = (x: number | undefined) => {
      if (x === undefined) return null;
      const href = classHref(ctx, x);
      const rs = classes(ctx).byUid.get(x) ?? [];
      return href ? { href, label: groupTitle(ctx, { id: '', kind: 'unit', uid: x, piece: null, rows: rs }) } : null;
    };
    const nav = sib.length > 1 ? siblings(ctx, { label: 'Classes', prev: link(sib[at - 1]), next: link(sib[at + 1]), at: [at + 1, sib.length] }) : '';
    return `${head}${piece ? subjectAids(ctx, piece) : ''}<div class="of-unit${side ? ' has-side' : ''}"><div class="of-unit-main" data-ms-queue data-ms-course>${progress}${list}</div>${side}</div>${nav}`;
  },
};
export default unit;
