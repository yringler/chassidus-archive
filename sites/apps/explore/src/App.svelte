<!--
  The shell: header, the current view, the player bar and the queue drawer. Draws at once;
  the data store fills in behind it (concept-interactive.md, Loading order).
-->
<script lang="ts">
  import type { Component } from 'svelte';
  import { router, shouldIntercept } from './lib/router.svelte';
  import { VIEWS, type ViewName } from './routes';
  import type { ViewModule, ViewProps } from './lib/view';
  import { data } from './lib/data.svelte';
  import { player } from './lib/player.svelte';
  import { queue } from './lib/queue.svelte';
  import { pick, tr, ui } from './lib/i18n.svelte';
  import { SITE, STUDY_AIDS, archiveUrl, siteUrl } from './lib/config';
  import Icon from './lib/Icon.svelte';
  import T from './lib/T.svelte';
  import NotesSetting from './shell/NotesSetting.svelte';
  import PlayerBar from './shell/PlayerBar.svelte';
  import QueueDrawer from './shell/QueueDrawer.svelte';
  import { NAV, VIEW_TITLE } from './shell/nav';
  import { place } from './lib/place.svelte';
  import Crumbs from './shell/Crumbs.svelte';
  import SectionIndex from './shell/SectionIndex.svelte';

  let mod = $state.raw<ViewModule | null>(null);
  let modView = $state<ViewName | null>(null);
  let loadError = $state<string | null>(null);
  let drawer = $state<ReturnType<typeof QueueDrawer> | null>(null);
  let head = $state<HTMLElement | null>(null);
  let menu = $state<HTMLDialogElement | null>(null);
  let menuBtn = $state<HTMLButtonElement | null>(null);
  let menuOpen = $state(false);
  let scheme = $state<'dark' | 'light'>(document.documentElement.classList.contains('wa-light') ? 'light' : 'dark');

  const route = $derived(router.route);
  const View = $derived(mod && route && modView === route.view ? (mod.default as Component<ViewProps>) : null);

  // Load the view module for the current route (each view is its own chunk).
  $effect(() => {
    const v = route?.view;
    if (!v || v === modView) return;
    let stale = false;
    loadError = null;
    VIEWS[v]().then(
      (m) => {
        if (stale) return;
        mod = m;
        modView = v;
      },
      (e: unknown) => {
        if (!stale) loadError = e instanceof Error ? e.message : String(e);
      },
    );
    return () => (stale = true);
  });

  // The header's height as `--xp-head-h` on :root (it wraps on phones): views pin their own
  // bars under it (Browse's dock and rail).
  $effect(() => {
    if (!head) return;
    const root = document.documentElement.style;
    const ro = new ResizeObserver(() => root.setProperty('--xp-head-h', `${head!.offsetHeight}px`));
    ro.observe(head);
    return () => {
      ro.disconnect();
      root.removeProperty('--xp-head-h');
    };
  });

  // Title and canonical link.
  $effect(() => {
    const site = pick(SITE.sites.explore.name);
    if (router.notFound) {
      document.title = `${tr('Not found', 'לא נמצא')} · ${site}`;
      return;
    }
    if (!route) return;
    const t = (mod && modView === route.view ? mod.title?.(route) : null) ?? VIEW_TITLE[route.view];
    document.title = `${pick(t)} · ${site}`;
    const path = mod && modView === route.view ? (mod.canonical?.(route) ?? null) : null;
    let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (path) {
      if (!link) {
        link = document.createElement('link');
        link.rel = 'canonical';
        document.head.append(link);
      }
      link.href = archiveUrl(path);
    } else link?.remove();
  });

  function onClick(e: MouseEvent) {
    const a = (e.target as Element | null)?.closest?.('a');
    if (!a || !(a instanceof HTMLAnchorElement) || !a.href) return;
    if (!shouldIntercept(e, a)) return;
    e.preventDefault();
    router.navigate(a.href);
  }

  function setScheme(s: 'dark' | 'light') {
    scheme = s;
    const c = document.documentElement.classList;
    c.toggle('wa-dark', s === 'dark');
    c.toggle('wa-light', s === 'light');
    try {
      localStorage.setItem('tlt:scheme', s);
    } catch {
      /* best effort */
    }
  }

  // The phone/tablet menu: a native modal <dialog> (focus trap, Escape). Its close event puts focus back on its button.
  function openMenu() {
    menu?.showModal();
    menuOpen = true;
  }
  function closeMenu() {
    menu?.close();
  }
  function onMenuClick(e: MouseEvent) {
    const t = e.target as Element | null;
    // A backdrop click (the dialog itself) or a link in the sheet closes it.
    if (t === menu || t?.closest?.('a')) closeMenu();
  }
  function onMenuClose() {
    menuOpen = false;
    menuBtn?.focus();
  }

  function onKey(e: KeyboardEvent) {
    const t = e.target as HTMLElement | null;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (e.key === ' ' && e.target === document.body && (player.now || queue.items.length)) {
      e.preventDefault();
      player.toggle();
    }
  }

  // Voices (a maamar's or section's readers) is part of Seforim; Today owns `/`, `/today` and `/day/…`.
  const current = (href: string) =>
    route !== null &&
    (href === '/' ? route.view === 'today' : href === '/seforim' ? route.view === 'seforim' || route.view === 'voices' : route.href.startsWith(href));
</script>

<svelte:window onpopstate={() => router.sync()} onclick={onClick} onkeydown={onKey} />

<a class="xp-skip" href="#main"><T en="Skip to content" he="דלג לתוכן" /></a>
<header class="xp-head" bind:this={head}>
  <a class="xp-brand" href="/">
    <span class="xp-logo" aria-hidden="true">✦</span>
    <T en={SITE.sites.explore.name.en} he={SITE.sites.explore.name.he} />
  </a>
  <nav class="xp-nav" aria-label={tr('Main', 'ראשי')}>
    {#each NAV as n (n.href)}
      <a href={n.href} aria-current={current(n.href) ? 'page' : undefined}><T {...n.label} /></a>
    {/each}
    <a class="xp-aids" href={STUDY_AIDS.href}><T {...STUDY_AIDS.label} /></a>
  </nav>
  <div class="xp-tools">
    {#if data.status.index === 'loading'}
      <span class="xp-loading" role="status"><T en="Loading the catalog…" he="טוען את הקטלוג…" /></span>
    {/if}
    <a class="xp-tool" href="/search" aria-label={tr('Search', 'חיפוש')} aria-current={route?.view === 'search' ? 'page' : undefined} data-testid="head-search"><Icon name="search" /></a>
    <button class="xp-tool" onclick={() => drawer?.open()} aria-label={tr('Queue', 'תור')} data-testid="head-queue">
      <Icon name="queue" /><span class="xp-n">{queue.items.length}</span>
    </button>
    <button
      class="xp-tool xp-menu-btn"
      bind:this={menuBtn}
      onclick={openMenu}
      aria-label={tr('Menu', 'תפריט')}
      aria-haspopup="dialog"
      aria-expanded={menuOpen}
      aria-controls="xp-menu"
      data-testid="head-menu"
    >
      <Icon name="menu" />
    </button>
    <button class="xp-tool xp-desk xp-lang" onclick={() => ui.toggle()} lang={ui.lang === 'he' ? 'en' : 'he'} data-testid="lang">
      {ui.lang === 'he' ? 'English' : 'עברית'}
    </button>
    <button
      class="xp-tool xp-desk"
      onclick={() => setScheme(scheme === 'dark' ? 'light' : 'dark')}
      aria-label={scheme === 'dark' ? tr('Light theme', 'ערכת נושא בהירה') : tr('Dark theme', 'ערכת נושא כהה')}
    >
      <Icon name={scheme === 'dark' ? 'sun' : 'moon'} />
    </button>
    <a class="xp-tool xp-desk xp-archive" href={siteUrl('archive')}><T {...SITE.sites.archive.name} /> <Icon name="external" /></a>
  </div>
</header>

<!-- The menu sheet (phone and tablet): the same destinations and tools as the desktop row. Hidden until opened. -->
<dialog
  id="xp-menu"
  class="xp-menu"
  bind:this={menu}
  aria-label={tr('Menu', 'תפריט')}
  onclose={onMenuClose}
  onclick={onMenuClick}
>
  <div class="xp-menu-top">
    <span class="xp-menu-title"><T en="Explore" he="סייר" /></span>
    <button class="xp-tool" onclick={closeMenu} aria-label={tr('Close menu', 'סגירת התפריט')}><Icon name="close" /></button>
  </div>
  <nav class="xp-menu-nav" aria-label={tr('Main', 'ראשי')}>
    {#each NAV as n (n.href)}
      <a href={n.href} aria-current={current(n.href) ? 'page' : undefined}><T {...n.label} /></a>
    {/each}
    <a href={STUDY_AIDS.href}><T {...STUDY_AIDS.label} /></a>
  </nav>
  <div class="xp-menu-tools">
    <NotesSetting />
    <button class="xp-menu-item" onclick={() => ui.toggle()} lang={ui.lang === 'he' ? 'en' : 'he'}>
      {ui.lang === 'he' ? 'English' : 'עברית'}
    </button>
    <button
      class="xp-menu-item"
      onclick={() => setScheme(scheme === 'dark' ? 'light' : 'dark')}
    >
      <Icon name={scheme === 'dark' ? 'sun' : 'moon'} />
      {scheme === 'dark' ? tr('Light theme', 'ערכת נושא בהירה') : tr('Dark theme', 'ערכת נושא כהה')}
    </button>
    <a class="xp-menu-item" href={siteUrl('archive')}><T {...SITE.sites.archive.name} /> <Icon name="external" /></a>
  </div>
</dialog>

{#if data.error}
  <p class="xp-banner" role="alert">
    <T en="Some data could not be loaded. Check the connection and reload." he="חלק מהנתונים לא נטענו. בדקו את החיבור וטענו מחדש." />
  </p>
{/if}

<main id="main" class="xp-main" tabindex="-1">
  {#if router.notFound}
    <section class="xp-notfound">
      <h1><T en="Not found" he="לא נמצא" /></h1>
      <p><T en="This address is not a page of the explorer." he="כתובת זו אינה דף בסייר." /></p>
      <p><a href="/"><T en="Go to Today" he="להיום" /></a></p>
    </section>
  {:else if loadError}
    <p role="alert"><T en="This view could not be loaded." he="לא ניתן לטעון תצוגה זו." /></p>
  {:else if View && route}
    {#if place.now}
      <Crumbs p={place.now} />
      {#if (place.now.sections?.length ?? 0) > 8}<SectionIndex sections={place.now.sections!} />{/if}
    {/if}
    <View {route} />
  {:else}
    <p class="xp-wait" aria-busy="true"><T en="Loading…" he="טוען…" /></p>
  {/if}
</main>

<footer class="xp-foot">
  <NotesSetting />
  <a href={STUDY_AIDS.href}><T {...STUDY_AIDS.label} /></a>
  <a href={archiveUrl('/about#ai-notes')}><T en="About the AI notes" he="על הסיכומים שנכתבו בבינה מלאכותית" /></a>
</footer>

<PlayerBar onqueue={() => drawer?.open()} />
<QueueDrawer bind:this={drawer} />

<style>
  :global(body) {
    min-height: 100dvh;
    color: var(--wa-color-text-normal);
    font-family: var(--wa-font-family-body);
  }
  .xp-skip {
    position: absolute;
    inset-inline-start: var(--wa-space-s);
    inset-block-start: -4rem;
    z-index: 30;
    padding: var(--wa-space-xs) var(--wa-space-s);
    background: var(--wa-color-surface-raised);
  }
  .xp-skip:focus {
    inset-block-start: var(--wa-space-s);
  }
  .xp-head {
    position: sticky;
    inset-block-start: 0;
    z-index: 10;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--wa-space-s) var(--wa-space-l);
    padding: var(--wa-space-s) var(--wa-space-l);
    background: color-mix(in oklab, var(--wa-color-surface-default) 75%, transparent);
    backdrop-filter: blur(12px);
    border-block-end: 1px solid var(--wa-color-surface-border);
  }
  .xp-brand {
    display: inline-flex;
    align-items: center;
    gap: var(--wa-space-xs);
    color: var(--wa-color-text-normal);
    font-size: var(--wa-font-size-l);
    font-weight: var(--wa-font-weight-bold);
    text-decoration: none;
  }
  .xp-logo {
    color: var(--wa-color-warning-fill-loud);
    text-shadow: 0 0 0.75rem var(--tlt-glow);
  }
  .xp-nav {
    display: flex;
    flex: 1;
    flex-wrap: wrap;
    gap: var(--wa-space-2xs);
  }
  .xp-nav a,
  .xp-menu-nav a {
    padding: var(--wa-space-2xs) var(--wa-space-s);
    color: var(--wa-color-text-quiet);
    text-decoration: none;
    border-radius: var(--wa-border-radius-pill);
  }
  .xp-nav a {
    padding-inline: var(--wa-space-xs);
  }
  .xp-nav a:hover,
  .xp-menu-nav a:hover {
    color: var(--wa-color-text-normal);
    background: var(--wa-color-neutral-fill-quiet);
  }
  .xp-nav a[aria-current='page'],
  .xp-menu-nav a[aria-current='page'] {
    color: var(--wa-color-brand-on-loud);
    background: var(--wa-color-brand-fill-loud);
  }
  /* The menu sheet: a top-anchored native dialog. Hidden on desktop, where the row holds everything. */
  .xp-menu {
    /* A column, so the rows span the sheet (the base dialog style lays its children out in a row). */
    display: flex;
    flex-direction: column;
    align-items: stretch;
    inset-block-start: 0;
    inset-inline: 0;
    width: 100%;
    max-width: 100%;
    max-height: 100dvh;
    margin: 0;
    padding: var(--wa-space-xs) var(--wa-space-m) var(--wa-space-l);
    overflow-y: auto;
    color: var(--wa-color-text-normal);
    background: var(--wa-color-surface-raised);
    border: 0;
    border-block-end: 1px solid var(--wa-color-surface-border);
    box-shadow: var(--wa-shadow-l);
  }
  /* Closed, the sheet is gone (the flex above would otherwise show it on desktop too). */
  .xp-menu:not([open]) {
    display: none;
  }
  .xp-menu::backdrop {
    background: rgb(0 0 0 / 0.45);
  }
  @media (prefers-reduced-motion: no-preference) {
    .xp-menu[open] {
      animation: xp-menu-in 0.18s ease-out;
    }
  }
  @keyframes xp-menu-in {
    from {
      transform: translateY(-100%);
    }
  }
  .xp-menu-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 2.75rem;
  }
  .xp-menu-title {
    font-weight: var(--wa-font-weight-bold);
    font-size: var(--wa-font-size-l);
  }
  .xp-menu-nav {
    display: grid;
    margin-block: var(--wa-space-xs);
  }
  .xp-menu-nav a {
    display: flex;
    align-items: center;
    min-height: 3rem;
    padding-inline: var(--wa-space-m);
    font-size: var(--wa-font-size-m);
  }
  .xp-menu-tools {
    display: grid;
    gap: var(--wa-space-2xs);
    padding-block-start: var(--wa-space-s);
    border-block-start: 1px solid var(--wa-color-surface-border);
  }
  .xp-menu-item {
    display: flex;
    align-items: center;
    gap: var(--wa-space-xs);
    min-height: 3rem;
    padding-inline: var(--wa-space-m);
    color: var(--wa-color-text-normal);
    font: inherit;
    text-decoration: none;
    background: transparent;
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-m);
  }
  .xp-menu-item:hover {
    background: var(--wa-color-neutral-fill-quiet);
  }
  /* Two classes: .xp-tool (below) sets display, and this must beat it on desktop. */
  .xp-tool.xp-menu-btn {
    display: none;
    justify-content: center;
    width: 2.75rem;
    min-height: 2.75rem;
    margin: 0;
    padding: 0;
  }
  .xp-tools {
    display: flex;
    align-items: center;
    gap: var(--wa-space-2xs);
  }
  .xp-tool {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: var(--wa-space-2xs);
    min-height: 2.25rem;
    padding: 0 var(--wa-space-s);
    color: var(--wa-color-text-normal);
    font: inherit;
    font-size: var(--wa-font-size-s);
    text-decoration: none;
    background: transparent;
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-pill);
    box-shadow: none;
  }
  .xp-tool:hover {
    background: var(--wa-color-neutral-fill-quiet);
  }
  .xp-n {
    font-variant-numeric: tabular-nums;
  }
  .xp-loading {
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
  }
  @media (max-width: 100rem) {
    /* Still announced to screen readers; shown, it would push the links onto a second row while the catalog loads. */
    .xp-loading {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  }
  /* The seventh link has no room here; the footer and the Stories page have it. */
  /* Seven destinations and the tools on one row, down to where the menu takes over (64rem). */
  @media (max-width: 74rem) {
    .xp-head {
      column-gap: var(--wa-space-s);
    }
    .xp-nav {
      gap: 0;
    }
    .xp-nav a {
      font-size: var(--wa-font-size-s);
    }
  }
  @media (max-width: 86rem) {
    .xp-nav .xp-aids {
      display: none;
    }
  }
  .xp-banner {
    margin: 0;
    padding: var(--wa-space-s) var(--wa-space-l);
    color: var(--wa-color-danger-on-loud);
    background: var(--wa-color-danger-fill-loud);
  }
  .xp-main {
    max-width: 72rem;
    margin-inline: auto;
    min-height: calc(100dvh - var(--xp-head-h, 3.85rem) - 6rem);
    padding: var(--wa-space-l);
    outline: none;
  }
  .xp-foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--wa-space-2xs) var(--wa-space-l);
    max-width: 72rem;
    margin-inline: auto;
    /* The last thing on the page clears the player. */
    padding: 0 var(--wa-space-l) calc(var(--xp-player-h, 0px) + var(--wa-space-l));
    font-size: var(--wa-font-size-s);
  }
  .xp-foot a {
    padding-block: var(--wa-space-s);
  }
  .xp-wait {
    color: var(--wa-color-text-quiet);
  }
  /* Phone and tablet (up to 64rem, 1024px): one row of brand, queue and menu. The six links and the
     tools move into the menu sheet. Desktop keeps the full row. Phones are under 40rem (640px). */
  @media (max-width: 64rem) {
    .xp-head {
      flex-wrap: nowrap;
      gap: var(--wa-space-2xs);
      padding-block: 0.3125rem;
      padding-inline: var(--wa-space-s);
    }
    .xp-nav,
    .xp-desk {
      display: none;
    }
    .xp-tool.xp-menu-btn {
      display: inline-flex;
    }
    /* The base button styles add a 2.5px vertical margin; the row is exactly the 44px tap target. */
    .xp-tool {
      height: 2.75rem;
      min-height: 2.75rem;
      margin: 0;
    }
    .xp-tool:not(.xp-menu-btn) {
      min-width: 2.75rem;
      justify-content: center;
    }
    .xp-brand {
      min-height: 2.75rem;
      min-width: 0;
      font-size: var(--wa-font-size-m);
    }
    .xp-tools {
      margin-inline-start: auto;
      gap: var(--wa-space-2xs);
    }
  }
  /* The AI notes panel (packages/ui/src/notes-element.ts) starts under the header, and the page stands beside it. */
  :global(html) {
    --tlt-notes-top: var(--xp-head-h, 3.85rem);
  }
  @media (min-width: 64.01rem) {
    :global(html.tlt-notes-open) :is(.xp-main, .xp-foot) {
      margin-inline-end: 30rem;
    }
  }
  /* In the family app the native top bar already names the tool, so the brand goes on phones only. */
  @media (max-width: 39.99rem) {
    :global(.tlt-family) .xp-brand {
      display: none;
    }
    :global(.tlt-family) .xp-head {
      padding-block: 2px;
    }
  }
</style>
