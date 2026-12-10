import { uiLang } from '@tlt/ui/lang';
import { STRINGS, type StringKey } from '../shared/i18n';

export function tr(k: StringKey): string {
  return STRINGS[k][uiLang() === 'he' ? 1 : 0];
}
export { uiLang };
