/** The twelve page modules (concept-minisites.md "Page modules"). */
import type { ModuleDef } from '../../build/context';
import calendar from './calendar/index';
import course from './course/index';
import guide from './guide/index';
import home from './home/index';
import people from './people/index';
import piece from './piece/index';
import prose from './prose/index';
import queue from './queue/index';
import section from './section/index';
import shelf from './shelf/index';
import timeline from './timeline/index';
import today from './today/index';
import toc from './toc/index';

export const MODULE_DEFS: Record<string, ModuleDef> = { home, guide, toc, section, shelf, people, course, today, calendar, timeline, piece, queue, prose };
