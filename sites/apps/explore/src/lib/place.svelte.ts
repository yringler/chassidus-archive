/**
 * Where the reader is (the design's C7 breadcrumb, C8 siblings, C1 section index): a view says
 * `place.set({ trail, current, prev, next, sections })` from an `$effect`, and the shell draws the
 * breadcrumb, the previous / next line and, on a long page, the "On this page" index above the
 * view. A place belongs to the path it was set on, so a view that has not set one yet shows none.
 */
import { router } from './router.svelte';

export interface Link {
  href: string;
  label: string;
}
export interface Section {
  /** The id of the section's element (a `details[data-sec]` opens when its entry is used). */
  id: string;
  label: string;
  count?: number;
}
export interface Place {
  /** From the top down, without the current page. */
  trail: Link[];
  current: string;
  prev?: Link | null;
  next?: Link | null;
  /** What `prev` / `next` step through, for their accessible name ("Speakers", "Years"). */
  sibs?: string;
  sections?: Section[];
}

class PlaceStore {
  value = $state.raw<(Place & { path: string }) | null>(null);
  set(p: Place): void {
    this.value = { ...p, path: router.route?.path ?? '' };
  }
  /** The place of the current path, or null. */
  get now(): Place | null {
    const v = this.value;
    return v && v.path === router.route?.path ? v : null;
  }
}

export const place = new PlaceStore();
