/** The /queue route as a view module (it is part of the shell, not a view folder). */
import type { CanonicalFn, TitleFn } from '../lib/view';
import QueuePage from './QueuePage.svelte';

export default QueuePage;
export const title: TitleFn = () => ({ en: 'Queue', he: 'תור' });
export const canonical: CanonicalFn = () => null;
