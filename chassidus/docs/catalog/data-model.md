# Data model

The shapes below are inferred from real responses captured on 2026-12-09 (not committed; the links below go to the live endpoints, and [`raw/README.md`](../../raw/README.md#samplesjson-cdn-catalog-endpoint-samples) says how to recapture the samples and what they held). Watch the ID types: **item IDs are numbers, category IDs are strings** (because of composite IDs such as `"8-97"`), and author counts are sometimes strings (`"3431"`).

## TypeScript types (inferred)

```ts
type Lang = "en" | "he" | "yi";
type Trilingual = Record<Lang, string>;

/** Category as it appears nested (in categories[], subCategories[], suggestions). */
interface CategoryRef {
  id: string;                 // numeric string, or "{authorId}-{categoryId}" for author-scoped trees
  title: string;              // single language (the library's language)
  totalPages: number;         // pages of 25 items; 0 for branch nodes and for stubs
  subtitle: string | null;
  seriesId: string | null;    // null except on 50 Yiddish categories (values 1-3, full crawl); meaning unknown
  isToggle: boolean;          // UI: render children as a collapsible toggle list
  totalSubCategories?: number;
  totalSoundtracks?: number;  // number of items directly in this category
  subCategories?: CategoryRef[]; // inlined 2 levels deep from /categories/{id}; deeper levels are stubs
}

interface BreadcrumbEntry {
  id: string;                 // category id, "authors", or an author id
  title: string;
  isToggle: boolean;
  type: "category" | "page" | "author";
}

/** GET /categories/{id} */
interface Category extends CategoryRef {
  path: BreadcrumbEntry[];    // root → self
  totalSubCategories: number;
  totalSoundtracks: number;
  subCategories: CategoryRef[];
}

interface AuthorRef {
  id: number;                 // 0 = "no author"
  name: Trilingual;
  totalClasses?: number;      // present on /items/{id}; fresher than /authors/{lang}
}

/** Element of GET /categories/{id}/pages/{n} */
interface ItemSummary {
  id: number;
  title: string;
  filePath: string | null;    // usually "{first 2 digits of id, zero-padded}/{id}/", e.g. "11/11013/", "01/1/"; 1,176 exceptions (another id's folder, "sicha-yomi/<uuid>/", "dummy"); null for link items
  fileName: string | null;    // slug without ".mp3"; null for link items
  duration: number | null;    // seconds
  categories: CategoryRef[];  // direct parent categories (an item can be in several)
  author: AuthorRef;
  hasBookVersion: boolean;    // "View Sefer" button, which is not implemented yet
  isDegraded: boolean;        // true on 123 items (full crawl); probably flags poor audio quality
  subtitle: string | null;
  linkType: "SOUNDTRACK" | "CATEGORY" | null; // non-null = pointer item, no audio of its own
  linkTarget: string | null;  // item id (SOUNDTRACK) or category id (CATEGORY)
  metadata: unknown | null;   // null, or the string "hr2" (88 items, full crawl)
  isAllowDownload: boolean;   // UI only: hides the Download button (e.g. recordings of the Rebbe)
}

/** GET /items/{id} */
interface Item extends ItemSummary {
  topics: { id: number; title: Trilingual }[];
  upcomingSoundtracks: Record<string /* categoryId */, {
    currentTrackPosition: number;
    playlistItemsCount: number;
    playlist: ItemSummary[];  // neighbouring items for "Upcoming tracks"
  }>;
}

/** GET /authors/{lang}; note the misspelling "latter" */
type AuthorIndex = { latter: string; authors: (AuthorRef & { totalClasses: number })[] }[];

/** GET /authors/{id} */
interface AuthorDetail {
  id: number;
  name: Trilingual;
  categoriesByLanguage: Record<Lang, CategoryRef[]>; // ids like "8-97"
  itemsCount: Record<Lang, number | string>;
}

/** GET /config/{lang} */
interface Config {
  sideBar: {
    rootCategory: number;
    colors: Record<string, string>;            // section id → hex color
    availableLibraries: Record<Lang, number>;  // {"en":1,"yi":96,"he":378}
  };
  dynamicContent: { weeklyCategoryId: string; holidayCategoryId: string };
}

/** GET /home-content/{lang} */
interface HomeContent {
  dailyStudies: { name: string; entityName: "item" | "category"; entityId: number }[];
  suggestions: { redirectId?: number; category: CategoryRef }[];
}

/** GET /cache-version */
interface CacheVersion { timestamp: string } // ISO date
```

## Notes

- Topics have no endpoint. They exist only inside `Item.topics`; collect them while enumerating items.
- `author.id === 0` means no author.
- Link items (`linkType != null`) have `filePath`, `fileName` and `duration` set to `null`. Examples: [items/48000.json](https://json.heichalapp.com/items/48000) (SOUNDTRACK → 47999), [items/49208.json](https://json.heichalapp.com/items/49208) (CATEGORY → 63616).
- `ItemSummary` on page responses has everything except `topics` and `upcomingSoundtracks`, so the paged lists alone are enough to build audio URLs.
