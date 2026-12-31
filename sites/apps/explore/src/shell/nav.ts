/** The header's navigation (bilingual labels) and default titles per view. */
import type { Bilingual } from '@tlt/data/types';
import type { ViewName } from '../routes';

export const NAV: { view: ViewName; href: string; label: Bilingual }[] = [
  { view: 'today', href: '/', label: { en: 'Today', he: 'היום' } },
  { view: 'browse', href: '/browse', label: { en: 'Browse', he: 'עיון' } },
  { view: 'seforim', href: '/seforim', label: { en: 'Seforim', he: 'ספרים' } },
  { view: 'speaker', href: '/speakers', label: { en: 'Speakers', he: 'מגידי שיעור' } },
  { view: 'timeline', href: '/timeline', label: { en: 'Timeline', he: 'ציר זמן' } },
  { view: 'stories', href: '/stories', label: { en: 'Stories', he: 'סיפורים' } },
  { view: 'ask', href: '/ask', label: { en: 'Ask', he: 'שאלות' } },
];

export const VIEW_TITLE: Record<ViewName, Bilingual> = {
  today: { en: 'Today', he: 'היום' },
  browse: { en: 'Browse', he: 'עיון' },
  seforim: { en: 'Seforim', he: 'ספרים' },
  voices: { en: 'Voices', he: 'קולות' },
  speaker: { en: 'Speakers', he: 'מגידי שיעור' },
  timeline: { en: 'Timeline', he: 'ציר זמן' },
  stories: { en: 'Stories', he: 'סיפורים' },
  search: { en: 'Search', he: 'חיפוש' },
  ask: { en: 'Ask the classes', he: 'שאלו את השיעורים' },
  playlist: { en: 'A playlist of parts of classes', he: 'רשימת השמעה של קטעי שיעורים' },
  shared: { en: 'An answer from the classes', he: 'תשובה מתוך השיעורים' },
  queue: { en: 'Queue', he: 'תור' },
};
