/** `<wa-slider>` under `onScrub()`, as in the mini-sites' player. What it seeks to is in `window.seeks`. */
import '@awesome.me/webawesome/dist/components/slider/slider.js';
import type WaSlider from '@awesome.me/webawesome/dist/components/slider/slider.js';
import { onScrub } from '../src/player/scrub';

const seeks: number[] = [];
Object.assign(window, { seeks });
onScrub(document.querySelector<WaSlider>('wa-slider')!, () => {}, (s) => seeks.push(s));
