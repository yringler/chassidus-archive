/**
 * The sampled HTML validation of A1's acceptance: `html-validate` (recommended preset plus
 * the document rules) over `n` pages sampled evenly from every route, always including the
 * first route of each kind of path (`/`, `/r/…`, `/c/…`, …).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HtmlValidate } from 'html-validate';

const routeFile = (p: string) => (p === '/' ? 'index.html' : `${p.slice(1)}.html`);

export const VALIDATOR_CONFIG = {
  extends: ['html-validate:recommended', 'html-validate:document'],
  rules: {
    // Bilingual chrome writes both language sets; long titles are data.
    'long-title': 'off',
    // Hebrew and English text are both in every page; the validator cannot know which is shown.
    'no-inline-style': 'off',
    // <bdi> wrappers inside links and headings are intended.
    'prefer-native-element': 'off',
    // Custom element <tlt-player> (U1) is not in the validator's element table.
    'no-unknown-elements': 'off',
    // Scripts and the stylesheet are same-origin, content-hashed files.
    'require-sri': 'off',
  },
} as const;

export interface SampleResult {
  checked: number;
  errors: number;
  failedPages: number;
  messages: string[];
}

export async function validateSample(out: string, paths: readonly string[], n: number): Promise<SampleResult> {
  const pick = new Set<string>();
  const kinds = new Map<string, string>();
  for (const p of paths) {
    const k = p.split('/').slice(0, 2).join('/');
    if (!kinds.has(k)) kinds.set(k, p);
  }
  for (const p of kinds.values()) pick.add(p);
  const step = Math.max(1, paths.length / Math.max(1, n - pick.size));
  for (let i = 0; pick.size < Math.min(n, paths.length) && i < paths.length; i += step) pick.add(paths[Math.floor(i)]!);
  const hv = new HtmlValidate(VALIDATOR_CONFIG as never);
  const res: SampleResult = { checked: 0, errors: 0, failedPages: 0, messages: [] };
  for (const p of pick) {
    const html = readFileSync(join(out, routeFile(p)), 'utf8');
    const report = await hv.validateString(html, p);
    res.checked++;
    if (!report.valid) {
      res.failedPages++;
      for (const r of report.results)
        for (const m of r.messages) {
          if (m.severity !== 2) continue;
          res.errors++;
          res.messages.push(`${p}:${m.line}:${m.column} ${m.ruleId}: ${m.message}`);
        }
    }
  }
  return res;
}
