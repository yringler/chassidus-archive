/// <reference types="svelte" />
/// <reference types="vite/client" />
import type { SiteConfig } from '@tlt/data/types';

declare global {
  /** `config/site.json`, injected at build time by scripts/vite.ts (no host is written in the code). */
  const __TLT_SITE__: SiteConfig;
  /** URL folder of the @tlt/ui assets (css, fonts, icons): `/assets/ui/<hash>`. */
  const __TLT_UI_BASE__: string;
}
export {};
