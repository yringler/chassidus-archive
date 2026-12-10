<!-- /queue: the whole queue, the Continue shelf, and export/import of the listening state. -->
<script lang="ts">
  import type { ViewProps } from '../lib/view';
  import { queue } from '../lib/queue.svelte';
  import { tr } from '../lib/i18n.svelte';
  import ContinueShelf from '../lib/components/ContinueShelf.svelte';
  import QueueList from './QueueList.svelte';

  let { route }: ViewProps = $props();
  let msg = $state('');

  function exportState() {
    const blob = new Blob([queue.export()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'explore-listening.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function importState(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!f) return;
    try {
      const n = queue.import(await f.text());
      msg = tr(`Restored ${n} saved items.`, `שוחזרו ${n} פריטים.`);
    } catch {
      msg = tr('That file is not an explorer export.', 'הקובץ אינו קובץ ייצוא של הסייר.');
    }
  }
</script>

<div class="xp-page" data-route={route.path}>
  <h1>{tr('Queue', 'תור')}</h1>
  <QueueList />
  <ContinueShelf max={12} />
  <section class="xp-io">
    <h2>{tr('Your listening state', 'מצב ההאזנה שלך')}</h2>
    <p>
      {tr(
        'The queue and saved positions live only in this browser. Export them to a file to move them to another device.',
        'התור והמיקומים השמורים נשמרים רק בדפדפן זה. ייצאו אותם לקובץ כדי להעביר למכשיר אחר.',
      )}
    </p>
    <button onclick={exportState}>{tr('Export', 'ייצוא')}</button>
    <label class="xp-import">
      {tr('Import', 'ייבוא')}
      <input type="file" accept="application/json,.json" onchange={importState} />
    </label>
    <p role="status">{msg}</p>
  </section>
</div>

<style>
  .xp-page {
    display: flex;
    flex-direction: column;
    gap: var(--wa-space-l);
  }
  .xp-import input {
    margin-inline-start: var(--wa-space-xs);
  }
</style>
