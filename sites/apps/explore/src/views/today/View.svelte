<!--
  Today (package X2; concept-interactive.md, "1. Today"): "what should I learn today?" in one
  screen. The calendar wheel of the year with the selected day at its centre, the day's
  stack (about the day / said on it, with a remembered speaker and language filter), this
  Shabbos's parsha, what is coming up, and the day's portions of the daily cycles
  (Rambam 1 and 3 chapters, Tanya Yomi; owner decision 5).

  Tanya Yomi, when the luach day has `learning.tanya.portion` (pipeline d1-10): two stacks. "Today's
  portion" is the day's daily-Tanya classes (`portion.r`), with the cycle (`portion.cycle`, never
  the date's own year) and, per chapter, its `part` ("Middle of <chapter>"). "The whole chapter"
  is every class on each `portion.chapters[].sid` (the section facet; daily rows are not in it), a
  superset of the portion, with its count and the same filter in Browse. Without `portion` (older
  builds, the fixture) the single stack over `learning.tanya.sids` stays.

  URL state: `/today` or `/day/MM-DD` (the selected day), `night=1` (after nightfall: the
  anchor moves to the next Hebrew date), `table=1` (the wheel as a table), `sp`, `language`
  and `role=about|said` (the day stack's filters).
-->
<script lang="ts">
  import type { LuachDay, Sid, Subject } from '@tlt/data/types';
  import type { ViewProps } from '../../lib/view';
  import { data, todayIso } from '../../lib/data.svelte';
  import type { FacetGroup, FacetValue, Filter } from '../../lib/engine-protocol';
  import { href, router } from '../../lib/router.svelte';
  import { labelOf, nameOf, pick, tr, ui } from '../../lib/i18n.svelte';
  import { archiveUrl } from '../../lib/config';
  import { browseHref, slugMap } from '../../lib/browse';
  import { formatCount } from '../../lib/format';
  import Icon from '../../lib/Icon.svelte';
  import ContinueShelf from '../../lib/components/ContinueShelf.svelte';
  import Wheel from './Wheel.svelte';
  import Brief from './Brief.svelte';
  import Others from './Others.svelte';
  import Stack from './Stack.svelte';
  import MonthGrid from './MonthGrid.svelte';
  import { place } from '../../lib/place.svelte';
  import { buildRing, comingUp, dayIndex, dayTotal, findCal, isShabbos, mmdd } from './ring';
  import { CYCLE, chapterName, partPrefix } from '../../lib/tanya';
  import { engine } from '../../lib/engine.svelte';
  import { daySubjects, storyFilter } from '../stories/model';

  let { route }: ViewProps = $props();

  const q = $derived(route.query);
  const night = $derived(q.get('night') === '1');
  const table = $derived(q.get('table') === '1');
  const role = $derived.by(() => {
    const r = q.get('role');
    return r === 'about' || r === 'said' ? r : null;
  });
  const spSel = $derived.by(() => {
    const v = Number(q.get('sp'));
    return q.get('sp') && Number.isInteger(v) ? v : null;
  });
  const langSel = $derived.by(() => {
    const v = q.get('language');
    return v === 'he' || v === 'yi' || v === 'en' ? v : null;
  });

  const days = $derived(data.luach?.days ?? []);
  const todayAt = $derived(dayIndex(days, todayIso()));
  const anchor = $derived(todayAt < 0 ? -1 : Math.min(days.length - 1, todayAt + (night ? 1 : 0)));
  const ring = $derived(buildRing(days, Math.max(0, anchor), data.counts));
  const param = $derived(route.params['day'] ?? null);
  /** `/day/MM`: a month, not a day. */
  const month = $derived(param && /^\d\d$/.test(param) ? param : null);
  const at = $derived(param ? findCal(days, anchor, param) : anchor);
  const day: LuachDay | undefined = $derived(days[at]);
  const sel = $derived(at >= anchor && at - anchor < ring.days.length ? at - anchor : -1);
  const calSid = $derived(day?.cal ?? (param ? `cal:${param}` : null));
  const sub = $derived(calSid ? data.subjectBySid(calSid) : undefined);
  const total = $derived(calSid ? dayTotal(data.counts, calSid) : { about: 0, said: 0, all: 0 });

  // Breadcrumb on a day page: Today › Kislev › 19 Kislev.
  $effect(() => {
    if (!param || month) return;
    const m = data.subjectBySid(`cal:${param.slice(0, 2)}`);
    place.set({ trail: [{ href: '/', label: tr('Today', 'היום') }, ...(m ? [{ href: `/day/${m.slug}`, label: labelOf(m) }] : [])], current: labelOf(sub) || (day ? pick(day.hd) : param) });
  });

  // ---- navigation ---------------------------------------------------------------------
  function go(path: string, patch: Record<string, string | null> = {}, replace = true) {
    const p = new URLSearchParams(q);
    for (const [k, v] of Object.entries(patch)) v === null ? p.delete(k) : p.set(k, v);
    router.navigate(href(path, p), { replace, scroll: false });
  }
  const pathOf = (j: number) => (j === anchor ? '/today' : `/day/${mmdd(days[j]!.cal) ?? ''}`);
  const select = (k: number) => go(pathOf(anchor + k));
  const step = (d: number) => sel >= 0 && select((sel + d + ring.days.length) % ring.days.length);

  // ---- the day stack's filters, remembered ----------------------------------------------
  const KEY = 'tlt:today:filter';
  let restored = false;
  $effect(() => {
    if (restored) return;
    restored = true;
    if (q.has('sp') || q.has('language')) return;
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { sp?: number | null; language?: string | null } | null;
      if (s && (s.sp != null || s.language))
        go(route.path, { sp: s.sp != null ? String(s.sp) : null, language: s.language ?? null });
    } catch {
      /* ignore */
    }
  });
  function setFilter(patch: { sp?: number | null; language?: string | null }) {
    const next = { sp: patch.sp === undefined ? spSel : patch.sp, language: patch.language === undefined ? langSel : patch.language };
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* private mode */
    }
    go(route.path, { sp: next.sp != null ? String(next.sp) : null, language: next.language ?? null, role: null }, false);
  }

  /** A day-stack outline entry: this page with the speaker or language filter set (the role kept). */
  const narrowDay = (level: 'sp' | 'l', v: FacetValue) => {
    const p = new URLSearchParams(q);
    p.set(level === 'sp' ? 'sp' : 'language', String(v));
    return href(route.path, p);
  };

  let spCounts = $state<[FacetValue, number][]>([]);
  let lCounts = $state<[FacetValue, number][]>([]);
  function oncounts(c: Partial<Record<FacetGroup, [FacetValue, number][]>>) {
    spCounts = (c.sp ?? []).filter(([v, n]) => n > 0 || v === spSel).sort((a, b) => data.rebbeFirst(Number(a[0]), Number(b[0])) || b[1] - a[1]);
    lCounts = (c.l ?? []).filter(([v, n]) => n > 0 || v === langSel);
  }
  const LANGS: Record<string, [string, string]> = { he: ['Hebrew', 'עברית'], yi: ['Yiddish', 'יידיש'], en: ['English', 'אנגלית'] };

  const dayFilter: Filter | null = $derived.by(() => {
    if (!sub) return null;
    const f: Filter = { calendar: [sub.i] };
    if (spSel !== null) f.sp = [spSel];
    if (langSel) f.l = [langSel];
    return f;
  });

  // ---- stories of the Rebbe for the day (zichronos.app): the same filter as /stories and Browse ----
  const storySubs = $derived(day && data.subjects ? daySubjects(day, (sid) => data.subjectBySid(sid)) : sub ? [sub] : []);
  let stories = $state(0);
  $effect(() => {
    const subs = storySubs;
    stories = 0;
    if (!subs.length || !data.manifest?.counts.by_src.zichronos) return;
    let stale = false;
    engine.query({ filter: storyFilter(subs), limit: 0 }).then((r) => !stale && (stories = r.total), () => {});
    return () => (stale = true);
  });

  // ---- Shabbos, coming up, daily learning -----------------------------------------------
  const shabbosAt = $derived.by(() => {
    if (!day) return -1;
    for (let j = at; j < Math.min(days.length, at + 7); j++) if (isShabbos(days[j]!.d)) return j;
    return -1;
  });
  const subs = (sids: readonly Sid[]): Subject[] => sids.map((s) => data.subjectBySid(s)).filter((s): s is Subject => !!s);
  const filterOf = (ss: readonly Subject[]): Filter | null => {
    if (!ss.length) return null;
    const f: Record<string, number[]> = {};
    for (const s of ss) (f[s.facet] ??= []).push(s.i);
    return f as Filter;
  };
  const parsha = $derived(subs(day?.parsha ?? []));
  /** A Tanya chapter with its work (`Igeres HaKodesh 27`), from the subject and its parent. */
  const chName = (s: Subject) => chapterName(s, data.subject(s.parent), ui.lang);
  const parshaIl = $derived(subs(day?.parsha_il ?? []));
  const ilDiffers = $derived(!!day && day.parsha.join() !== day.parsha_il.join());
  const upcoming = $derived(at >= 0 ? comingUp(days, at, data.counts) : []);
  const up0 = $derived(upcoming[0]);
  const up0Sub = $derived(up0 ? data.subjectBySid(up0.sid) : undefined);

  const LEARN = [
    { key: 'rambam1', en: 'Rambam · one chapter', he: 'רמב״ם · פרק אחד ליום' },
    { key: 'rambam3', en: 'Rambam · three chapters', he: 'רמב״ם · שלושה פרקים ליום' },
    { key: 'tanya', en: 'Tanya Yomi', he: 'תניא יומי' },
  ] as const;

  // ---- formatting ------------------------------------------------------------------------
  const fmt = (n: number) => formatCount(n, ui.lang);
  const civilFmt = $derived(
    new Intl.DateTimeFormat(ui.lang === 'he' ? 'he-IL' : 'en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
  );
  const shortFmt = $derived(new Intl.DateTimeFormat(ui.lang === 'he' ? 'he-IL' : 'en-US', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }));
  const civil = (d: string, short = false) => (short ? shortFmt : civilFmt).format(new Date(`${d}T00:00:00Z`));
  /** A calendar subject's label when it names the day ("Purim Katan"), not just the date: its `cal_kind`. */
  const named = (s: Subject | undefined) => (s && (s.cal_kind === 'named_date' || s.cal_kind === 'named') ? labelOf(s) : '');
  const sidLabel = (sid: Sid) => labelOf(data.subjectBySid(sid)) || sid.replace(/^\w+:/, '').replace(/_/g, ' ');
  /**
   * Every named day of the selected date: the date's own name ("Yud-Tes Kislev"), then the luach's
   * `events` (all of hebcal's: Rosh Chodesh Teves and Chanukah day 6 on 30 Kislev), else, in a build
   * without them, its named-day sids. Diaspora schedule; Israeli civil days left out.
   */
  const dayNames = $derived.by((): string[] => {
    const out: string[] = [];
    const add = (x: string) => x && !out.includes(x) && out.push(x);
    add(named(sub));
    if (day?.events) {
      for (const e of day.events) {
        if (e.only === 'israel' || /modern/.test(e.cat) || e.desc === 'Chag HaBanot') continue;
        add(e.day ? tr(`Chanukah, day ${e.day}`, `חנוכה, יום ${'אבגדהוזח'[e.day - 1]}׳`) : ui.lang === 'he' ? e.he : e.desc);
      }
    } else for (const n of day?.named ?? []) add(sidLabel(n));
    return out;
  });
  const look = $derived(data.subjects ? slugMap(data.subjects) : null);
  const inDays = (n: number) =>
    n === 1 ? tr('tomorrow', 'מחר') : ui.lang === 'he' ? `בעוד ${n} ימים` : `in ${n} days`;
  const isToday = $derived(at === todayAt && !night);
  const eyebrow = $derived(
    at === anchor ? (night ? tr('Tonight', 'הלילה') : tr('Today', 'היום')) : at === anchor + 1 ? tr('Tomorrow', 'מחר') : civil(day?.d ?? '', true),
  );
</script>

<div class="td" style:--td-c-about="var(--wa-color-cyan-60)" style:--td-c-shab="var(--wa-color-orange-60)">
  {#if month}
    <MonthGrid mm={month} />
  {:else if !data.luach}
    <div class="td-loading" aria-busy="true"><p>{tr('Loading the calendar…', 'טוען את הלוח…')}</p></div>
  {:else}
    <section class="td-hero" aria-label={tr('The calendar', 'הלוח')}>
      <div class="td-wheelcol">
        <Wheel {ring} {sel} onselect={select} {table}>
          {#snippet center()}
            <span class="td-eyebrow" class:now={isToday} data-testid="today-eyebrow">{eyebrow}</span>
            <h1 class="td-hd" data-testid="today-date">
              {#if day}<bdi>{pick(day.hd)}</bdi>{:else}<bdi>{labelOf(sub) || param}</bdi>{/if}
            </h1>
            {#if day}
              <span class="td-alt" lang={ui.lang === 'he' ? 'en' : 'he'} dir={ui.lang === 'he' ? 'ltr' : 'rtl'}>{ui.lang === 'he' ? day.hd.en : day.hd.he}</span>
              <span class="td-civil" data-testid="today-civil">{civil(day.d)}</span>
            {/if}
            {#if dayNames.length}
              <span class="td-named" data-testid="today-named">
                {#each dayNames as n (n)}<bdi dir="auto">{n}</bdi>{/each}
              </span>
            {/if}
            {#if day}
              <span class="td-parsha" data-testid="today-parsha">
                {#if day.parsha.length}
                  {tr('Parshas', 'פרשת')} <bdi>{day.parsha.map(sidLabel).join(' – ')}</bdi>
                {:else}
                  {tr('Yom Tov', 'יום טוב')}
                {/if}
              </span>
            {/if}
          {/snippet}
        </Wheel>
        {#if table && day}
          <p class="td-tablehead">
            <strong>{pick(day.hd)}</strong> · {civil(day.d)}
            {#if day.parsha.length}· {tr('Parshas', 'פרשת')} <bdi>{day.parsha.map(sidLabel).join(' – ')}</bdi>{/if}
          </p>
        {/if}
        <div class="td-bar">
          <div class="td-nav">
            <button class="td-ico" onclick={() => step(-1)} disabled={sel < 0} aria-label={tr('Previous day', 'היום הקודם')}>
              <Icon name="previous" flip={ui.dir === 'rtl'} />
            </button>
            <button class="td-chip" onclick={() => go(night ? '/today' : '/today')} aria-current={at === anchor ? 'date' : undefined}>
              {night ? tr('Tonight', 'הלילה') : tr('Today', 'היום')}
            </button>
            <button class="td-ico" onclick={() => step(1)} disabled={sel < 0} aria-label={tr('Next day', 'היום הבא')}>
              <Icon name="next" flip={ui.dir === 'rtl'} />
            </button>
          </div>
          <div class="td-nav">
            <button class="td-chip" aria-pressed={night} onclick={() => go(param ? route.path : '/today', { night: night ? null : '1' })}
              title={tr('The Hebrew day starts at nightfall', 'היום העברי מתחיל בלילה')}>
              <Icon name="moon" />{tr('After nightfall', 'אחרי צאת הכוכבים')}
            </button>
            <button class="td-chip" aria-pressed={table} onclick={() => go(route.path, { table: table ? null : '1' })}>
              {table ? tr('Show as wheel', 'הצג כגלגל') : tr('Show as table', 'הצג כטבלה')}
            </button>
          </div>
        </div>
        {#if !table}
          <ul class="td-legend" aria-label={tr('Legend', 'מקרא')}>
            <li><i class="sw about"></i>{tr('About the day', 'על היום')}</li>
            <li><i class="sw said"></i>{tr('Said on the day', 'נאמרו ביום')}</li>
            <li><i class="sw shab"></i>{tr('Shabbos: the parsha', 'שבת: הפרשה')}</li>
            <li class="td-q">{tr('Tick length: recordings (square-root scale)', 'אורך הקו: מספר ההקלטות (סולם שורש)')}</li>
          </ul>
        {/if}
      </div>

      <div class="td-daycol">
        <Stack id="stack-day" filter={dayFilter} {role} roleSid={calSid} counts={['sp', 'l']} {oncounts} narrow={narrowDay} tone="warning">
          {#snippet head(n)}
            <span class="td-kicker">{isToday ? tr('For today', 'להיום') : tr('For this day', 'ליום זה')}</span>
            <h2>
              <bdi>{named(sub) || (day ? pick(day.dm ?? day.hd) : labelOf(sub))}</bdi>
              {#if n !== null}<span class="td-n" data-testid="day-total">{fmt(n)}</span>{/if}
            </h2>
            {#if sub}
              <a class="td-out" href={archiveUrl(sub.path)}>{tr('Calendar page', 'דף בלוח')} <Icon name="external" /></a>
            {/if}
            {#if stories && look}
              <a class="td-out" href={browseHref({ filter: storyFilter(storySubs) }, look)} data-testid="day-stories">{fmt(stories)} {stories === 1 ? tr('story of the Rebbe', 'סיפור על הרבי') : tr('stories of the Rebbe', 'סיפורים על הרבי')}</a>
            {/if}
          {/snippet}
          {#snippet controls()}
            <div class="td-tabs" role="group" aria-label={tr('Which recordings', 'אילו הקלטות')}>
              {#each [[null, tr('All', 'הכול'), total.all], ['about', tr('About the day', 'על היום'), total.about], ['said', tr('Said on the day', 'נאמרו ביום'), total.said]] as const as [r, label, n] (r)}
                <button class="td-tab" data-role={r ?? 'all'} aria-pressed={role === r} onclick={() => go(route.path, { role: r }, false)}>
                  {#if r}<i class="sw {r}"></i>{/if}{label}
                  {#if spSel === null && !langSel}<span class="td-q">{fmt(n)}</span>{/if}
                </button>
              {/each}
            </div>
            <div class="td-filters">
              <label>
                <span>{tr('Speaker', 'מגיד שיעור')}</span>
                <select onchange={(e) => setFilter({ sp: e.currentTarget.value ? Number(e.currentTarget.value) : null })}>
                  <option value="" selected={spSel === null}>{tr('Everyone', 'כולם')}</option>
                  {#each spCounts as [v, n] (v)}
                    <option value={String(v)} selected={v === spSel}>{nameOf(data.speaker(Number(v))) || `#${v}`} ({fmt(n)})</option>
                  {/each}
                </select>
              </label>
              <label>
                <span>{tr('Language', 'שפה')}</span>
                <select onchange={(e) => setFilter({ language: e.currentTarget.value || null })}>
                  <option value="" selected={!langSel}>{tr('Any', 'כל השפות')}</option>
                  {#each lCounts as [v, n] (v)}
                    <option value={String(v)} selected={v === langSel}>{LANGS[String(v)] ? pick({ en: LANGS[String(v)]![0], he: LANGS[String(v)]![1] }) : String(v)} ({fmt(n)})</option>
                  {/each}
                </select>
              </label>
              {#if dayFilter && look}
                <a class="td-out" href={browseHref({ filter: dayFilter }, look)}>{tr('Open in Browse', 'פתח בעיון')}</a>
              {/if}
            </div>
          {/snippet}
          {#snippet empty()}
            <p class="td-q">
              {#if spSel !== null || langSel}
                {tr('No recordings for this day with these filters.', 'אין הקלטות ליום זה עם הסינון הזה.')}
                <button class="td-link" onclick={() => setFilter({ sp: null, language: null })}>{tr('Clear filters', 'נקה סינון')}</button>
              {:else}
                {tr('No recordings are tagged with this date yet. Turn the wheel to a longer tick.', 'אין עדיין הקלטות המתויגות בתאריך זה. סובבו את הגלגל לקו ארוך יותר.')}
              {/if}
            </p>
          {/snippet}
        </Stack>
      </div>
    </section>

    <ContinueShelf max={4} />

    <details class="td-fold" data-sec id="s-week">
      <summary>
        <h2>{tr('This week', 'השבוע')}</h2>
        <span class="td-q">{tr('This Shabbos', 'שבת זו')}: <bdi>{parsha.map(labelOf).join(' – ') || '…'}</bdi>{#if up0} · {tr('Coming up', 'בקרוב')}: <bdi>{named(up0Sub) || sidLabel(up0.sid)}</bdi>{/if}</span>
      </summary>
    <section class="td-grid" aria-label={tr('This week', 'השבוע')}>
      <Stack id="stack-shabbos" filter={filterOf(parsha)} tone="said">
        {#snippet head(n)}
          <span class="td-kicker">
            {tr('This Shabbos', 'שבת זו')}{#if shabbosAt >= 0}<span class="td-q"> · {civil(days[shabbosAt]!.d, true)}</span>{/if}
          </span>
          <h2>
            {#if parsha.length}{tr('Parshas', 'פרשת')} <bdi>{parsha.map(labelOf).join(' – ')}</bdi>{:else if day && !day.parsha.length}{tr('Yom Tov', 'יום טוב')}{:else}…{/if}
            {#if n !== null && parsha.length}<span class="td-n">{fmt(n)}</span>{/if}
          </h2>
          {#if ilDiffers}
            <span class="td-q">{tr('In Israel', 'בארץ ישראל')}: <bdi>{parshaIl.map(labelOf).join(' – ') || tr('Yom Tov', 'יום טוב')}</bdi></span>
          {/if}
          {#if parsha.length === 1}
            <a class="td-out" href={archiveUrl(parsha[0]!.path)}>{tr('Parsha page', 'דף הפרשה')} <Icon name="external" /></a>
          {/if}
        {/snippet}
        {#snippet empty()}
          <p class="td-q">{day && !day.parsha.length ? tr('A Yom Tov Shabbos: no weekly parsha.', 'שבת של יום טוב: אין פרשת שבוע.') : tr('No recordings.', 'אין הקלטות.')}</p>
        {/snippet}
      </Stack>

      <Stack id="stack-coming" filter={up0Sub ? { [up0Sub.facet]: [up0Sub.i] } : null} tone="about">
        {#snippet head(n)}
          <span class="td-kicker">{tr('Coming up', 'בקרוב')}</span>
          {#if up0}
            <h2>
              <a href={pathOf(up0.at)} data-testid="coming-link"><bdi>{named(up0Sub) || sidLabel(up0.sid)}</bdi></a>
              {#if n !== null}<span class="td-n">{fmt(n)}</span>{/if}
            </h2>
            <span class="td-q">{pick(days[up0.at]!.hd)} · {inDays(up0.at - at)}</span>
          {:else}
            <h2>…</h2>
          {/if}
          {#if upcoming.length > 1}
            <ul class="td-next">
              {#each upcoming.slice(1) as u (u.sid)}
                <li>
                  <a href={pathOf(u.at)}><bdi>{named(data.subjectBySid(u.sid)) || sidLabel(u.sid)}</bdi></a>
                  <span class="td-q">{inDays(u.at - at)} · {fmt(u.total)}</span>
                </li>
              {/each}
            </ul>
          {/if}
        {/snippet}
      </Stack>
    </section>
    </details>

    {#if day}
      <details class="td-fold" data-sec id="s-learn">
      <summary>
        <h2 id="td-learn-h">{tr('Daily learning', 'שיעורים יומיים')}</h2>
        <span class="td-q">{LEARN.map((c) => (day.learning[c.key] ? pick(day.learning[c.key]!.label) : '')).filter(Boolean).join(' · ')}</span>
      </summary>
      <section class="td-learn" aria-labelledby="td-learn-h">
        <div class="td-grid3">
          {#each LEARN as c (c.key)}
            {@const r = day.learning[c.key]}
            {@const ss = subs(r?.sids ?? [])}
            {#if c.key === 'tanya' && r?.portion}
              {@const pt = r.portion}
              {@const chs = pt.chapters.map((x) => ({ ...x, s: x.sid ? data.subjectBySid(x.sid) : undefined }))}
              {@const whole = subs(pt.chapters.flatMap((x) => (x.sid ? [x.sid] : [])))}
              {@const wf = filterOf(whole)}
              <div class="td-tycol" data-testid="tanya-col">
                <Stack id="stack-tanya" filter={null} ordinals={pt.r}>
                  {#snippet head(n)}
                    <span class="td-kicker">{pick(c)} · {isToday ? tr("Today's portion", 'השיעור של היום') : tr("The day's portion", 'השיעור של יום זה')}</span>
                    <h3 data-testid="learn-tanya"><bdi>{pick(r.brief ?? r.label)}</bdi>
                      {#if n !== null}<span class="td-n" data-testid="portion-n">{fmt(n)}</span>{/if}
                    </h3>
                    <p class="td-parts">
                      <span class="td-cycle" data-testid="tanya-cycle" data-cycle={pt.cycle}>{tr(CYCLE[pt.cycle].en, CYCLE[pt.cycle].he)}</span>
                      {#each chs as x, k (k)}
                        <span class="td-q" data-part={x.part}>{partPrefix(x.part, ui.lang)}
                          {#if x.s}<a href={archiveUrl(x.s.path)}><bdi>{chName(x.s)}</bdi></a>{:else}<bdi dir="auto">{x.unit}</bdi>{/if}</span>
                      {/each}
                    </p>
                    {#if wf}<span class="td-q">{pt.chapters.some((x) => x.part !== 'whole')
                      ? tr('Part of the chapter: every class on the whole chapter is below.', 'חלק מהפרק: כל השיעורים על הפרק כולו למטה.')
                      : tr('The whole chapter: every class on it is below.', 'הפרק כולו: כל השיעורים עליו למטה.')}</span>{/if}
                    <Brief portion={pt} />
                  {/snippet}
                  {#snippet empty()}
                    <p class="td-q">{tr('No daily classes on this portion in the archive yet.', 'אין עדיין שיעורים יומיים על קטע זה בארכיון.')}</p>
                  {/snippet}
                </Stack>
                <Others portion={pt} />
                {#if wf}
                  <Stack id="stack-tanya-chapter" filter={wf}>
                    {#snippet head(n)}
                      <span class="td-kicker">{whole.length > 1 ? tr('The whole chapters', 'הפרקים כולם') : tr('The whole chapter', 'הפרק כולו')}</span>
                      <h3 data-testid="learn-tanya-chapter"><bdi>{whole.map(chName).join(' · ')}</bdi>
                        {#if n !== null}<span class="td-n" data-testid="chapter-n">{fmt(n)}</span>{/if}
                      </h3>
                      <span class="td-q">{pt.chapters.some((x) => x.part !== 'whole')
                        ? (isToday
                          ? tr("Every class on the chapter; today's portion is part of it.", 'כל השיעורים על הפרק; השיעור של היום הוא חלק ממנו.')
                          : tr("Every class on the chapter; the day's portion is part of it.", 'כל השיעורים על הפרק; השיעור של יום זה הוא חלק ממנו.'))
                        : tr('Every class on the chapter, not only the daily ones.', 'כל השיעורים על הפרק, לא רק היומיים.')}</span>
                      <ul class="td-chs">
                        {#each whole as w (w.sid)}
                          <li>
                            <bdi>{chName(w)}</bdi>:
                            <a class="td-out" href={archiveUrl(w.path)}>{tr('Section page', 'דף הפרק')} <Icon name="external" /></a>
                            · <a href="/voices/{w.slug}">{tr('Voices', 'קולות')}</a>
                          </li>
                        {/each}
                        {#if n !== null && look}
                          <li><a href={browseHref({ filter: wf }, look)} data-testid="chapter-browse">{tr(`All ${fmt(n)} in Browse`, `כל ה־${fmt(n)} בעיון`)}</a></li>
                        {/if}
                      </ul>
                    {/snippet}
                    {#snippet empty()}
                      <p class="td-q">{tr('No classes on this chapter in the archive yet.', 'אין עדיין שיעורים על פרק זה בארכיון.')}</p>
                    {/snippet}
                  </Stack>
                {/if}
              </div>
            {:else}
            <Stack id="stack-{c.key}" filter={r ? filterOf(ss) : null}>
              {#snippet head(n)}
                <span class="td-kicker">{pick(c)}</span>
                <h3 data-testid="learn-{c.key}"><bdi>{r ? pick(r.label) : '—'}</bdi>
                  {#if n !== null && ss.length}<span class="td-n">{fmt(n)}</span>{/if}
                </h3>
                {#if ss.length === 1}
                  <a class="td-out" href={archiveUrl(ss[0]!.path)}>{tr('Section page', 'דף הפרק')} <Icon name="external" /></a>
                {/if}
              {/snippet}
              {#snippet empty()}
                <p class="td-q">{tr('No classes on this portion in the archive yet.', 'אין עדיין שיעורים על קטע זה בארכיון.')}</p>
              {/snippet}
            </Stack>
            {/if}
          {/each}
        </div>
      </section>
      </details>
    {/if}
  {/if}
</div>

<style>
  .td {
    --td-c-said: var(--wa-color-purple-60);
    display: flex;
    flex-direction: column;
    gap: var(--wa-space-xl);
    padding-block: var(--wa-space-m) var(--wa-space-2xl);
  }
  :global(.wa-light) .td {
    --td-c-said: var(--wa-color-purple-50);
  }
  .td :global(.sw) {
    display: inline-block;
    width: 0.65rem;
    height: 0.65rem;
    margin-inline-end: 0.35rem;
    border-radius: 2px;
  }
  .td :global(.sw.about) {
    background: var(--td-c-about);
  }
  .td :global(.sw.said) {
    background: var(--td-c-said);
  }
  .td :global(.sw.shab) {
    background: var(--td-c-shab);
    border-radius: 50%;
  }
  .td-hero {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--wa-space-xl);
    align-items: start;
  }
  @media (min-width: 60rem) {
    .td-hero {
      grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
    }
    .td-wheelcol {
      position: sticky;
      top: var(--wa-space-m);
    }
  }
  .td-wheelcol {
    display: flex;
    flex-direction: column;
    gap: var(--wa-space-s);
    container-type: inline-size;
  }
  .td-eyebrow {
    padding: 0.1rem 0.6rem;
    color: var(--wa-color-text-quiet);
    font-size: clamp(0.7rem, 2.6cqi, 0.85rem);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    border-radius: var(--wa-border-radius-pill);
  }
  .td-eyebrow.now {
    color: var(--wa-color-warning-on-loud);
    background: var(--wa-color-warning-fill-loud);
  }
  .td-hd {
    margin: 0.2rem 0 0;
    font-size: clamp(1.15rem, 6cqi, 2.1rem);
    line-height: 1.1;
  }
  .td-alt {
    font-size: clamp(0.8rem, 3.2cqi, 1.05rem);
    color: var(--wa-color-text-quiet);
  }
  .td-civil {
    margin-top: 0.15rem;
    color: var(--wa-color-text-quiet);
    font-size: clamp(0.65rem, 2.5cqi, 0.85rem);
  }
  .td-named {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.25rem;
    margin-top: 0.35rem;
  }
  .td-named bdi {
    padding: 0 0.5rem;
    font-size: clamp(0.65rem, 2.5cqi, 0.8rem);
    color: var(--wa-color-warning-on-quiet);
    background: var(--wa-color-warning-fill-quiet);
    border-radius: var(--wa-border-radius-pill);
  }
  .td-parsha {
    margin-top: 0.4rem;
    font-size: clamp(0.75rem, 3cqi, 1rem);
    color: var(--td-c-shab);
  }
  .td-tablehead {
    margin: 0;
  }
  .td-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: var(--wa-space-s) var(--wa-space-l);
  }
  .td-nav {
    display: flex;
    align-items: center;
    gap: var(--wa-space-2xs);
  }
  .td-chip,
  .td-ico,
  .td-tab {
    display: inline-flex;
    align-items: center;
    gap: var(--wa-space-2xs);
    min-height: 2.25rem;
    padding: 0 var(--wa-space-s);
    color: var(--wa-color-text-normal);
    font: inherit;
    font-size: var(--wa-font-size-s);
    background: var(--wa-color-neutral-fill-quiet);
    border: 1px solid transparent;
    border-radius: var(--wa-border-radius-pill);
    cursor: pointer;
  }
  .td-ico {
    justify-content: center;
    width: 2.25rem;
    padding: 0;
  }
  .td-ico:disabled {
    opacity: 0.4;
  }
  .td-chip:hover,
  .td-ico:hover:not(:disabled),
  .td-tab:hover {
    background: var(--wa-color-neutral-fill-normal);
  }
  .td-chip[aria-pressed='true'],
  .td-tab[aria-pressed='true'] {
    color: var(--wa-color-brand-on-quiet);
    background: var(--wa-color-brand-fill-quiet);
    border-color: var(--wa-color-brand-border-loud);
  }
  .td-chip[aria-current='date'] {
    color: var(--wa-color-warning-on-loud);
    background: var(--wa-color-warning-fill-loud);
  }
  .td-legend {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--wa-space-2xs) var(--wa-space-m);
    margin: 0;
    padding: 0;
    font-size: var(--wa-font-size-s);
    list-style: none;
  }
  .td-q {
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
  }
  .td-kicker {
    display: block;
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-xs);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .td :global(.td-head h2),
  .td :global(.td-head h3) {
    margin: 0.15rem 0 0.1rem;
    font-size: var(--wa-font-size-l);
    line-height: 1.25;
  }
  .td :global(.td-head h3) {
    font-size: var(--wa-font-size-m);
  }
  .td-hero :global(.td-head h2) {
    font-size: var(--wa-font-size-xl);
  }
  .td-n {
    margin-inline-start: 0.4rem;
    padding: 0 0.5rem;
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
    font-weight: normal;
    vertical-align: middle;
    background: var(--wa-color-neutral-fill-quiet);
    border-radius: var(--wa-border-radius-pill);
  }
  .td-out {
    display: inline-flex;
    align-items: center;
    gap: 0.2rem;
    font-size: var(--wa-font-size-s);
  }
  .td-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: var(--wa-space-2xs);
  }
  .td-filters {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: var(--wa-space-s);
  }
  .td-filters label {
    display: flex;
    flex: 1 1 10rem;
    flex-direction: column;
    gap: 0.15rem;
    font-size: var(--wa-font-size-xs);
    color: var(--wa-color-text-quiet);
  }
  .td-filters select {
    min-height: 2.25rem;
    padding: 0 var(--wa-space-s);
    color: var(--wa-color-text-normal);
    font: inherit;
    font-size: var(--wa-font-size-s);
    background: var(--wa-color-surface-lowered);
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-m);
  }
  .td-link {
    padding: 0;
    color: var(--wa-color-text-link);
    font: inherit;
    text-decoration: underline;
    background: none;
    border: 0;
    cursor: pointer;
  }
  .td-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
    gap: var(--wa-space-l);
  }
  .td-fold {
    margin: 0;
  }
  .td-fold summary {
    justify-content: start;
    flex-wrap: wrap;
    gap: 0 var(--wa-space-m);
  }
  .td-fold summary h2 {
    margin: 0;
    font-size: var(--wa-font-size-l);
  }
  .td-fold[open] > section {
    padding: var(--wa-space-s);
  }
  .td-grid3 {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
    gap: var(--wa-space-l);
  }
  .td-tycol {
    display: flex;
    flex-direction: column;
    gap: var(--wa-space-m);
    min-width: 0;
  }
  .td-parts {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--wa-space-2xs) var(--wa-space-s);
    margin: 0.1rem 0;
  }
  .td-cycle {
    padding: 0 0.5rem;
    font-size: var(--wa-font-size-xs);
    color: var(--wa-color-brand-on-quiet);
    background: var(--wa-color-brand-fill-quiet);
    border-radius: var(--wa-border-radius-pill);
  }
  .td-chs {
    margin: var(--wa-space-2xs) 0 0;
    padding: 0;
    list-style: none;
    font-size: var(--wa-font-size-s);
  }
  .td-next {
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
    margin: var(--wa-space-xs) 0 0;
    padding: 0;
    list-style: none;
    font-size: var(--wa-font-size-s);
  }
  .td-next li {
    display: flex;
    justify-content: space-between;
    gap: var(--wa-space-s);
  }
  .td-loading {
    min-height: 60vh;
    display: grid;
    place-items: center;
    color: var(--wa-color-text-quiet);
  }
</style>
