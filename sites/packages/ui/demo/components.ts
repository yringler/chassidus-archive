/** Web Awesome components used on the demo page, with the local icon library. */
import '@awesome.me/webawesome/dist/components/button/button.js';
import '@awesome.me/webawesome/dist/components/card/card.js';
import '@awesome.me/webawesome/dist/components/switch/switch.js';
import '@awesome.me/webawesome/dist/components/badge/badge.js';
import '@awesome.me/webawesome/dist/components/icon/icon.js';
import { registerLocalIcons } from '../src/icons';

registerLocalIcons(new URL('../icons', import.meta.url).pathname);
