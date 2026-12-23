/**
 * Class notes on a recording page (docs/transcript-features.md): the card, and one outline whose sections open to their
 * gist and moments. Everything shown is a field of `RecordingNotes` (`dist/notes/v1/<id>.json`); a page with no notes
 * gets nothing from here. The times are plain `?t=` links that work without JavaScript; seek.js plays them in place, and
 * live.js marks the section being heard.
 */
import type { NoteMoment, NoteSection, RecordingDetail, RecordingNotes, TextPair } from '@tlt/data/types';
import type { Ctx, Model } from '../../build/contract';

/** A longer outline is shown as closed groups: the recording's classes when it holds more than one, else its hours. */
const GROUP_OVER = 20;
/** Questions and moments listed before the rest is folded. */
const QUESTIONS = 3;

const MOMENT: Record<NoteMoment['kind'], readonly [string, string]> = {
  story: ['Story', 'סיפור'], mashal: ['Mashal', 'משל'], example: ['Example', 'דוגמה'], question: ['Question', 'שאלה'], definition: ['Definition', 'הגדרה'],
  vort: ['Vort', 'ווארט'], custom: ['Custom', 'מנהג'], practical: ['To do', 'למעשה'], textual_note: ['On the wording', 'הערה בנוסח'],
};

/** A text of the notes: both languages, or the one that is approved (in both interfaces, isolated). */
export function words(ctx: Ctx, t: TextPair | null): string {
  if (!t) return '';
  return t[0] !== null && t[1] !== null ? ctx.ui(ctx.esc(t[0]), ctx.esc(t[1])) : ctx.text(t[0] ?? t[1], t[0] === null ? 'he' : 'en');
}

const filled = (t: TextPair | null): t is TextPair => !!t && (t[0] !== null || t[1] !== null);

export function notesBlock(ctx: Ctx, model: Model, r: RecordingDetail, n: RecordingNotes | undefined): string {
  if (!n) return '';
  const time = (s: number) =>
    `<a class="cn-t" href="?t=${Math.floor(s)}" data-seek="${Math.floor(s)}" data-rec="${ctx.esc(r.id)}"><span class="vh">${ctx.ui('Play from', 'השמעה מ')} </span><bdi dir="ltr">${ctx.duration(s)}</bdi></a>`;

  const moment = (m: NoteMoment): string =>
    `<li>${time(m.s)}<div><p><span class="cn-k">${ctx.ui(...MOMENT[m.kind])}</span> <b>${words(ctx, m.title)}</b></p>` +
    (filled(m.gist) ? `<p>${words(ctx, m.gist)}</p>` : '') +
    (filled(m.answer) ? `<p><span class="cn-k">${ctx.ui('Answer', 'תשובה')}</span> ${words(ctx, m.answer)}</p>` : '') +
    (filled(m.teaches) ? `<p><span class="cn-k">${m.kind === 'mashal' ? ctx.ui('It stands for', 'הנמשל') : ctx.ui('What it teaches', 'ההוראה')}</span> ${words(ctx, m.teaches)}</p>` : '') +
    `</div></li>`;

  // Each moment goes to the section it starts in; one that starts between sections, to the section before it.
  const inside = new Map<NoteSection, NoteMoment[]>();
  const loose: NoteMoment[] = [];
  for (const m of n.moments) {
    const o = n.outline.filter((x) => x.s <= m.s).pop() ?? n.outline[0];
    if (!o) loose.push(m);
    else inside.set(o, [...(inside.get(o) ?? []), m]);
  }
  const section = (o: NoteSection): string => {
    const ms = inside.get(o) ?? [];
    const title = `<span class="cn-n">${words(ctx, o.title)}</span>`;
    const body = (filled(o.gist) ? `<p>${words(ctx, o.gist)}</p>` : '') + (ms.length ? `<ul class="cn-m">${ms.map(moment).join('')}</ul>` : '');
    return `<li data-s="${o.s}" data-e="${o.e}">${time(o.s)}${body ? `<details class="cn-d"><summary>${title}</summary>${body}</details>` : title}</li>`;
  };

  const groupsOf = (): { head: string; list: NoteSection[] }[] => {
    if (n.outline.length <= GROUP_OVER) return [{ head: '', list: n.outline }];
    const classes = n.sessions.length > 1;
    const starts = classes ? [...n.sessions].sort((a, b) => a - b) : [];
    const at = (o: NoteSection): number => (classes ? Math.max(0, starts.filter((s) => s <= o.s + 1).length - 1) : Math.floor(o.s / 3600));
    const by = new Map<number, NoteSection[]>();
    for (const o of n.outline) by.set(at(o), [...(by.get(at(o)) ?? []), o]);
    return [...by].map(([k, list]) => ({ head: classes ? ctx.ui(`Class ${k + 1}`, `שיעור ${k + 1}`) : ctx.ui(`Hour ${k + 1}`, `שעה ${k + 1}`), list }));
  };
  const groups = groupsOf();
  const list = (l: NoteSection[]) => `<ol class="cn-o">${l.map(section).join('')}</ol>`;
  const outline = n.outline.length
    ? `<h2 id="outline-h">${n.map ? ctx.ui('Map of the recording', 'מפת ההקלטה') : ctx.ui('Outline', 'תוכן השיעור')} <span class="count">${ctx.ui(`${n.outline.length} parts`, `${n.outline.length} חלקים`)}</span></h2>` +
      (groups.length === 1
        ? list(groups[0]!.list)
        : groups.map((g) => `<details class="fold cn-g"><summary><h3>${g.head}</h3> <span class="count"><bdi dir="ltr">${ctx.duration(g.list[0]!.s)}–${ctx.duration(g.list.at(-1)!.e)}</bdi> · ${ctx.ui(`${g.list.length} parts`, `${g.list.length} חלקים`)}</span></summary>${list(g.list)}</details>`).join(''))
    : loose.length
      ? `<h2 id="outline-h">${ctx.ui('In this class', 'בשיעור זה')}</h2><ul class="cn-m cn-top">${loose.map(moment).join('')}</ul>`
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
  const only = n.langs.length === 1 ? ` ${n.langs[0] === 'en' ? ctx.ui('In English only for now.', 'באנגלית בלבד לעת עתה.') : ctx.ui('In Hebrew only for now.', 'בעברית בלבד לעת עתה.')}` : '';
  const by =
    `<p class="cn-by">${ctx.ui('Written by computer from the recording. Tap a time to hear it.', 'נכתב על ידי מחשב מתוך ההקלטה. אפשר ללחוץ על זמן כדי לשמוע.')}${only}` +
    (report ? ` <a href="${ctx.esc(report.replace('{id}', encodeURIComponent(r.id)))}" rel="noopener" data-no-swap>${ctx.ui('Something wrong?', 'מצאתם טעות?')}</a>` : '') +
    `</p>`;
  return `<section class="cn" data-live="${ctx.esc(r.id)}">${card}${by}${outline}</section>`;
}
