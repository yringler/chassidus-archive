/** Entry: mount the shell at once, then let the data store fill in behind it. */
import { mount } from 'svelte';
import App from './App.svelte';
import { router } from './lib/router.svelte';
import { data } from './lib/data.svelte';
import { engine } from './lib/engine.svelte';
import { player } from './lib/player.svelte';
import { defineTltDownload } from './lib/ui-kit';

try {
  const s = localStorage.getItem('tlt:scheme');
  if (s === 'light' || s === 'dark') {
    document.documentElement.classList.toggle('wa-dark', s === 'dark');
    document.documentElement.classList.toggle('wa-light', s === 'light');
  }
} catch {
  /* storage blocked */
}

// Inside the family app (window.TLTFamily is set, possibly after this runs: the late "tltfamily" event covers it).
// The class lets the header drop the brand on phones, where the native top bar already names the tool.
const markFamily = () => {
  if ('TLTFamily' in window) document.documentElement.classList.add('tlt-family');
};
markFamily();
addEventListener('tltfamily', markFamily);

router.sync();
const target = document.getElementById('app')!;
target.textContent = '';
defineTltDownload();
mount(App, { target });

void data
  .start()
  .then(() => player.restore())
  .catch(() => {});
// The worker starts once the index is on the page (its own fetch is then a cache hit).
void data
  .load('index')
  .then(() => engine.start())
  .catch(() => {});

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => void navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
