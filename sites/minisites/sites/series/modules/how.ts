/**
 * series' `/how/` page: the prose of content/how.{en,he}.md (how progress is kept, in this
 * browser only), then the backup tools: export the heard set as a small JSON file, import one.
 * params: { file: "how" }.
 */
import type { ModuleDef } from '../../../build/context';
import prose from '../../../framework/modules/prose/index';
import { scriptTag } from './lib';

const how: ModuleDef = {
  name: 'site:how',
  pages(route, ctx) {
    return prose.pages(route, ctx);
  },
  render(page, route, ctx) {
    const b = (en: string, he: string) => ctx.b({ en, he });
    const tools = `<section class="sr-io" data-sr-io aria-labelledby="sr-io-h">
<h2 id="sr-io-h">${b('Back up or move your progress', 'גיבוי או העברה של ההתקדמות')}</h2>
<p class="sr-io-count" data-sr-io-count>${b('Classes marked heard in this browser:', 'שיעורים שסומנו כנשמעו בדפדפן זה:')} <b class="num" data-sr-io-n>–</b></p>
<p class="sr-io-btns"><button type="button" class="ms-btn" data-sr-export>${b('Export progress (JSON)', 'ייצוא ההתקדמות (JSON)')}</button>
<label class="ms-btn sr-import"><input type="file" accept="application/json,.json" data-sr-import> ${b('Import a progress file', 'ייבוא קובץ התקדמות')}</label></p>
<p class="sr-io-msg" data-sr-io-msg role="status" aria-live="polite"></p>
<noscript><p>${b('Export and import need JavaScript.', 'ייצוא וייבוא דורשים JavaScript.')}</p></noscript>
</section>`;
    return `${prose.render(page, route, ctx)}${tools}${scriptTag(ctx)}`;
  },
};
export default how;
