/** sippurim on the build when present: "Tell me a story" holds no memory and nothing of 40 minutes or more. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIST = resolve(import.meta.dirname, '../../../dist/mini/sippurim');
const read = (p: string) => readFileSync(join(DIST, p, 'index.html'), 'utf8');
const rows = (html: string) => [...html.matchAll(/<li [^>]*class="ms-row[ "][^>]*>/g)].map((m) => ({ id: /data-id="([^"]+)"/.exec(m[0])?.[1], d: Number(/data-d="(\d+)"/.exec(m[0])?.[1]) }));

describe.skipIf(!existsSync(join(DIST, 'memories')))('sippurim: Tell me a story', () => {
  it('picks stories under 40 minutes, never a memory', () => {
    const home = read('.');
    const hat = rows(home.slice(home.indexOf('class="sp-hat"'), home.indexOf('sp-total')));
    const mem = new Set(readdirSync(join(DIST, 'memories'), { withFileTypes: true }).filter((e) => e.isDirectory()).flatMap((e) => rows(read(`memories/${e.name}`)).map((r) => r.id)));
    expect(hat.length).toBeGreaterThan(40);
    expect(mem.size).toBeGreaterThan(100);
    expect(hat.filter((r) => !(r.d < 2400) || mem.has(r.id))).toEqual([]);
  });
});
