/** `site:daily`: the shared daily-cycle list (_lib/daily.ts), with the stories about the Hayom Yom under its list. */
import daily from '../../_lib/daily';
import { withStories } from '../../_lib/stories';

export default withStories(daily, (route) => (route.path === '/hayom-yom/' ? 'work:hayom_yom' : null));
