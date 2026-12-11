/**
 * The id an element of an imported today card gets on the page that imports it (client
 * initToday): the card's own ids (`card-<key>`, its `card-<key>-yi`/`-en` groups) stay, so
 * `#card-<key>` links land; every other id gets a `today-` prefix, so the page's own copy of a
 * row (the Rambam list page holds rows some days' cards hold too) keeps its id to itself.
 */
export function heroId(id: string): string {
  return id.startsWith('card-') ? id : `today-${id}`;
}
