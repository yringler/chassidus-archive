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
  import { SITE, archiveUrl, siteUrl } from './lib/config';
  import Icon from './lib/Icon.svelte';
  import T from './lib/T.svelte';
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
  <nav aria-label={tr('Main', 'ראשי')}>
    {#each NAV as n (n.href)}
      <a href={n.href} aria-current={current(n.href) ? 'page' : undefined}><T {...n.label} /></a>
    {/each}
  </nav>
  <div class="xp-tools">
    {#if data.status.index === 'loading'}
      <span class="xp-loading" role="status"><T en="Loading the catalog…" he="טוען את הקטלוג…" /></span>
    {/if}
    <button class="xp-tool" onclick={() => drawer?.open()} aria-label={tr('Queue', 'תור')} data-testid="head-queue">
      <Icon name="queue" /><span class="xp-n">{queue.items.length}</span>
    </button>
    <button class="xp-tool xp-lang" onclick={() => ui.toggle()} lang={ui.lang === 'he' ? 'en' : 'he'} data-testid="lang">
      {ui.lang === 'he' ? 'English' : 'עברית'}
    </button>
    <button
      class="xp-tool"
      onclick={() => setScheme(scheme === 'dark' ? 'light' : 'dark')}
      aria-label={scheme === 'dark' ? tr('Light theme', 'ערכת נושא בהירה') : tr('Dark theme', 'ערכת נושא כהה')}
    >
      <Icon name={scheme === 'dark' ? 'sun' : 'moon'} />
    </button>
    <a class="xp-tool xp-archive" href={siteUrl('archive')}><T {...SITE.sites.archive.name} /> <Icon name="external" /></a>
  </div>
</header>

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
  nav {
    display: flex;
    flex: 1;
    flex-wrap: wrap;
    gap: var(--wa-space-2xs);
  }
  nav a {
    padding: var(--wa-space-2xs) var(--wa-space-s);
    color: var(--wa-color-text-quiet);
    text-decoration: none;
    border-radius: var(--wa-border-radius-pill);
  }
  nav a:hover {
    color: var(--wa-color-text-normal);
    background: var(--wa-color-neutral-fill-quiet);
  }
  nav a[aria-current='page'] {
    color: var(--wa-color-brand-on-loud);
    background: var(--wa-color-brand-fill-loud);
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
  .xp-banner {
    margin: 0;
    padding: var(--wa-space-s) var(--wa-space-l);
    color: var(--wa-color-danger-on-loud);
    background: var(--wa-color-danger-fill-loud);
  }
  .xp-main {
    max-width: 72rem;
    margin-inline: auto;
    padding: var(--wa-space-l) var(--wa-space-l) 9rem;
    outline: none;
  }
  .xp-wait {
    color: var(--wa-color-text-quiet);
  }
  @media (max-width: 40rem) {
    .xp-head {
      padding-inline: var(--wa-space-s);
    }
    .xp-archive {
      display: none;
    }
  }
</style>
