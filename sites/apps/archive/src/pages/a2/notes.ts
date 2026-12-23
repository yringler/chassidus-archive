/**
 * Class notes on a recording page (docs/transcript-features.md): the card, and one outline whose sections open to their
 * gist and moments. Everything shown is a field of `RecordingNotes` (`dist/notes/v1/<id>.json`); a page with no notes
 * gets nothing from here. The times are plain `?t=` links that work without JavaScript; seek.js plays them in place, and
 * live.js marks the section being heard.
 */
import type { NoteMoment, NoteSection, RecordingDetail, RecordingNotes, TextPair } from '@tlt/data/types';
import { groupOutline, MOMENT_KIND, NOTES_WORDS as W, notice, onlyIn, partsOf, placeMoments, type Words } from '@tlt/ui/notes';
import { notesSettingHtml, SETTING_WORDS } from '@tlt/ui/notes-setting';
import type { Ctx, Model } from '../../build/contract';

/** Questions listed before the rest is folded. */
const QUESTIONS = 2;
/** Parts of an outline listed before the rest is folded. */
const PARTS = 7;
/** Hours or classes of a long recording listed before the rest is folded. */
const GROUPS = 16;

/** A text of the notes: both languages, or the one that is approved (in both interfaces, isolated). `data-ai-text` says that
 * the wording is the notes', not the site's: test/pagination.ts doesn't read it as the site's own counts. */
export function words(ctx: Ctx, t: TextPair | null): string {
  if (!t) return '';
  const html = t[0] !== null && t[1] !== null ? ctx.ui(ctx.esc(t[0]), ctx.esc(t[1])) : ctx.text(t[0] ?? t[1], t[0] === null ? 'he' : 'en');
  return `<span data-ai-text>${html}</span>`;
}

/** The button that puts the setting off or back on (@tlt/ui/notes-setting; client/ai.ts makes it work). */
export const notesSwitch = (ctx: Ctx, to: 'on' | 'off'): string =>
  `<button type="button" class="cn-go" data-tlt-ai-go="${to}">${to === 'off' ? ctx.ui(...SETTING_WORDS.turnOff) : ctx.ui(...SETTING_WORDS.turnOn)}</button>`;

/** The one line that stands in place of what "Off" hides. */
export const notesOff = (ctx: Ctx, attrs = ''): string => `<p class="cn-off" data-ai-off${attrs}>${ctx.ui(...SETTING_WORDS.isOff)} ${notesSwitch(ctx, 'on')}</p>`;

const NOTES_ID = 'ai-notes';
const OUTLINE_ID = 'outline-h';

/**
 * The line under the player: how much there is, and, once it plays, the part being heard (client/live.ts). It is a link to
 * the outline that works without JavaScript, and it takes its place from the start.
 */
export function notesLine(ctx: Ctx, n: Pick<RecordingNotes, 'outline' | 'moments'>): string {
  const what: Words = n.outline.length ? partsOf(n.outline.length) : W.inside;
  return (
    `<a class="cn-now" href="#${n.outline.length || n.moments.length ? OUTLINE_ID : NOTES_ID}" data-now data-ai-part>` +
    `<small class="cn-ai" aria-hidden="true">AI</small><span class="vh">${ctx.ui(...W.ai)}</span> · <span data-now-part>${ctx.ui(...what)}</span></a>`
  );
}

const filled = (t: TextPair | null): t is TextPair => !!t && (t[0] !== null || t[1] !== null);

export function notesBlock(ctx: Ctx, model: Model, r: RecordingDetail, n: RecordingNotes | undefined): string {
  if (!n) return '';
  const ui = (w: Words): string => ctx.ui(w[0], w[1]);
  const time = (s: number) =>
    `<a class="cn-t" href="?t=${Math.floor(s)}" data-seek="${Math.floor(s)}" data-rec="${ctx.esc(r.id)}"><span class="vh">${ui(W.playFrom)} </span><bdi dir="ltr">${ctx.duration(s)}</bdi></a>`;

  const momentBody = (m: NoteMoment): string =>
    (filled(m.gist) ? `<p>${words(ctx, m.gist)}</p>` : '') +
    (filled(m.answer) ? `<p><span class="cn-k">${ui(W.answer)}</span> ${words(ctx, m.answer)}</p>` : '') +
    (filled(m.teaches) ? `<p><span class="cn-k">${ui(m.kind === 'mashal' ? W.nimshal : W.teaches)}</span> ${words(ctx, m.teaches)}</p>` : '');
  const moment = (m: NoteMoment): string =>
    `<li>${time(m.s)}<div><p><span class="cn-k">${ui(MOMENT_KIND[m.kind])}</span> <b>${words(ctx, m.title)}</b></p>${momentBody(m)}</div></li>`;

  // Without an outline the moments are the list, so they fold like its parts.
  const point = (m: NoteMoment): string => {
    const t = `<span class="cn-n"><span class="cn-k">${ui(MOMENT_KIND[m.kind])}</span> ${words(ctx, m.title)}</span>`;
    const body = momentBody(m);
    return `<li data-s="${m.s}" data-e="${m.e}">${time(m.s)}${body ? `<details class="cn-d"><summary>${t}</summary>${body}</details>` : t}</li>`;
  };
  const { inside, loose } = placeMoments(n);
  const section = (o: NoteSection): string => {
    const ms = inside.get(o) ?? [];
    const title = `<span class="cn-n">${words(ctx, o.title)}</span>`;
    const body = (filled(o.gist) ? `<p>${words(ctx, o.gist)}</p>` : '') + (ms.length ? `<ul class="cn-m">${ms.map(moment).join('')}</ul>` : '');
    return `<li data-s="${o.s}" data-e="${o.e}">${time(o.s)}${body ? `<details class="cn-d"><summary>${title}</summary>${body}</details>` : title}</li>`;
  };

  const groups = groupOutline(n);
  const list = (l: NoteSection[]) => `<ol class="cn-o">${l.map(section).join('')}</ol>`;
  // A page of one recording stays under two screens (test/consumable.ts R2), so past PARTS the rest folds.
  const first = (li: string[], ol = (x: string[]) => `<ol class="cn-o">${x.join('')}</ol>`, shown = PARTS) => {
    const more = li.length - shown;
    return more <= 2 ? ol(li) : `${ol(li.slice(0, shown))}<details class="fold cn-g"><summary>${ctx.ui(`${more} more`, `עוד ${more}`)}</summary>${ol(li.slice(shown))}</details>`;
  };
  const outline = n.outline.length
    ? `<h2 id="${OUTLINE_ID}">${ui(n.map ? W.map : W.outline)} <span class="count">${ctx.ui(`${n.outline.length} parts`, `${n.outline.length} חלקים`)}</span></h2>` +
      (groups.length === 1
        ? first(groups[0]!.list.map(section))
        : first(groups.map((g) => `<details class="fold cn-g"><summary><h3>${g.head ? ui(g.head) : ''}</h3> <span class="count"><bdi dir="ltr">${ctx.duration(g.list[0]!.s)}–${ctx.duration(g.list.at(-1)!.e)}</bdi> · ${g.list.length === 1 ? ctx.ui('1 part', 'חלק אחד') : ctx.ui(`${g.list.length} parts`, `${g.list.length} חלקים`)}</span></summary>${list(g.list)}</details>`), (x) => x.join(''), GROUPS))
    : loose.length
      ? `<h2 id="${OUTLINE_ID}">${ui(W.inside)} <span class="count">${loose.length}</span></h2>${first(loose.map(point))}`
      : '';

  const ask = (q: RecordingNotes['questions'][number]) => `<li>${time(q.s)}<span>${words(ctx, q.q)}</span></li>`;
  const card =
    (filled(n.title) ? `<h2 id="notes-card-h">${words(ctx, n.title)}</h2>` : '') +
    (filled(n.summary) ? `<p class="cn-sum">${words(ctx, n.summary)}</p>` : filled(n.line) ? `<p class="cn-sum">${words(ctx, n.line)}</p>` : '') +
    (n.questions.length
      ? `<ul class="cn-q">${n.questions.slice(0, QUESTIONS).map(ask).join('')}</ul>` +
        (n.questions.length > QUESTIONS
          ? `<details class="cn-more"><summary>${ctx.ui(`${n.questions.length - QUESTIONS} more questions`, `עוד ${n.questions.length - QUESTIONS} שאלות`)}</summary><ul class="cn-q">${n.questions.slice(QUESTIONS).map(ask).join('')}</ul></details>`
          : '')
      : '');
  if (!card && !outline) return '';
  const report = model.site.report_url;
  const only = onlyIn(n);
  const ai = notice(n);
  const by =
    `<p class="cn-by" role="note"><strong>${ui(ai.lead)}</strong> ${ui(ai.full)}${only ? ` ${ui(only)}` : ''}` +
    (report ? ` <a href="${ctx.esc(report.replace('{id}', encodeURIComponent(r.id)))}" rel="noopener" data-no-swap>${ui(W.wrong)}</a>` : '') +
    ` ${notesSwitch(ctx, 'off')}</p>`;
  // The setting is also here, at the end, where someone who has read them decides.
  const foot = `<p class="cn-foot"><a href="/about#ai-notes">${ui(W.about)}</a>${notesSettingHtml()}</p>`;
  return `<section class="cn" id="${NOTES_ID}" data-live="${ctx.esc(r.id)}" data-ai-part>${by}${card}${outline}${foot}</section>${notesOff(ctx)}`;
}
