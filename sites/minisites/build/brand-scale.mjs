// @ts-check
/**
 * Brand scale: one key colour → the eleven Web Awesome tints `--wa-color-brand-95 … -05`
 * in OKLCH, plus the semantic brand tokens, each pair contrast-checked (WCAG 4.5:1).
 *
 * The key itself becomes `--wa-color-brand-fill-loud` (buttons, the play button). Its text
 * colour (`on-loud`) is white or the scale's darkest tint, whichever reaches 4.5:1; a key
 * for which neither does is rejected — mid-luminance colours (relative luminance about
 * 0.18–0.23, e.g. #808080 or #1e88c8) cannot carry text either way.
 *
 * Usage: `brandScale('#1f3a5f')` → { tints, tokens, css }; `node build/brand-scale.mjs '#1f3a5f'`.
 */
import { clampChroma, converter, formatHex, wcagContrast } from 'culori';

const toOklch = converter('oklch');

/** Tint name → OKLCH lightness target. */
export const TINTS = /** @type {const} */ ([
  ['95', 0.965], ['90', 0.925], ['80', 0.85], ['70', 0.77], ['60', 0.69], ['50', 0.61],
  ['40', 0.53], ['30', 0.44], ['20', 0.36], ['10', 0.28], ['05', 0.22],
]);

const MIN = 4.5;

/**
 * @param {string} key  `#rrggbb`
 * @returns {{ key: string, keyTint: string, tints: Record<string, string>, tokens: { light: Record<string,string>, dark: Record<string,string>, both: Record<string,string> }, pairs: {name: string, ratio: number}[], css: string }}
 */
export function brandScale(key) {
  if (!/^#[0-9a-fA-F]{6}$/.test(key)) throw new Error(`brand key "${key}" is not #rrggbb`);
  const k = toOklch(key);
  if (!k) throw new Error(`brand key "${key}" cannot be parsed`);
  const h = k.h ?? 0;
  const c = k.c ?? 0;
  /** @type {Record<string, string>} */
  const tints = {};
  let keyTint = '50';
  let best = Infinity;
  for (const [name, l] of TINTS) {
    const d = Math.abs(l - k.l);
    if (d < best) { best = d; keyTint = name; }
    const f = Math.max(0.18, 1 - ((l - k.l) / 0.62) ** 2);
    tints[name] = formatHex(clampChroma({ mode: 'oklch', l, c: c * f, h }, 'oklch'));
  }
  tints[keyTint] = key.toLowerCase();

  /** @type {{name: string, ratio: number}[]} */
  const pairs = [];
  /** First candidate (a tint name or a literal colour) that reaches 4.5:1 against `bg`. */
  const pick = (/** @type {string} */ name, /** @type {string} */ bg, /** @type {string[]} */ cands) => {
    for (const cand of cands) {
      const col = tints[cand] ?? cand;
      const r = wcagContrast(bg, col);
      if (r >= MIN) { pairs.push({ name, ratio: Math.round(r * 100) / 100 }); return tints[cand] ? `var(--wa-color-brand-${cand})` : cand; }
    }
    throw new Error(`brand key ${key}: ${name} cannot reach ${MIN}:1 (tried ${cands.join(', ')}); choose a darker or lighter key`);
  };
  const onLoud = pick('on-loud / fill-loud', key, ['#ffffff', '05']);
  const light = {
    '--wa-color-brand-fill-quiet': 'var(--wa-color-brand-95)',
    '--wa-color-brand-fill-normal': 'var(--wa-color-brand-90)',
    '--wa-color-brand-border-quiet': 'var(--wa-color-brand-90)',
    '--wa-color-brand-border-normal': 'var(--wa-color-brand-80)',
    '--wa-color-brand-on-quiet': pick('light on-quiet / fill-quiet', /** @type {string} */ (tints['95']), ['40', '30', '20', '10']),
    '--wa-color-brand-on-normal': pick('light on-normal / fill-normal', /** @type {string} */ (tints['90']), ['30', '20', '10', '05']),
  };
  const dark = {
    '--wa-color-brand-fill-quiet': 'var(--wa-color-brand-10)',
    '--wa-color-brand-fill-normal': 'var(--wa-color-brand-20)',
    '--wa-color-brand-border-quiet': 'var(--wa-color-brand-20)',
    '--wa-color-brand-border-normal': 'var(--wa-color-brand-30)',
    '--wa-color-brand-on-quiet': pick('dark on-quiet / fill-quiet', /** @type {string} */ (tints['10']), ['70', '80', '90', '95']),
    '--wa-color-brand-on-normal': pick('dark on-normal / fill-normal', /** @type {string} */ (tints['20']), ['80', '90', '95']),
  };
  const both = {
    '--wa-color-brand': key.toLowerCase(),
    '--wa-color-brand-fill-loud': key.toLowerCase(),
    '--wa-color-brand-border-loud': key.toLowerCase(),
    '--wa-color-brand-on-loud': onLoud,
    '--ms-brand-key': key.toLowerCase(),
    '--ms-brand-on': onLoud,
  };
  const decl = (/** @type {Record<string,string>} */ o) => Object.entries(o).map(([p, v]) => `  ${p}: ${v};`).join('\n');
  const tintDecl = Object.entries(tints).map(([n, v]) => `  --wa-color-brand-${n}: ${v};`).join('\n');
  const css = `/* brand scale from ${key} (build/brand-scale.mjs) */
:where(:root), .wa-light, .wa-dark, .wa-invert {
${tintDecl}
${decl(both)}
}
:where(:root), .wa-light {
${decl(light)}
}
.wa-dark, .wa-light .wa-invert {
${decl(dark)}
}
`;
  return { key: key.toLowerCase(), keyTint, tints, tokens: { light, dark, both }, pairs, css };
}

/** WCAG contrast of two colours (for the theme checks). */
export function contrast(/** @type {string} */ a, /** @type {string} */ b) {
  return wcagContrast(a, b);
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const key = process.argv[2] ?? '';
  try {
    const r = brandScale(key);
    console.log(r.css);
    for (const p of r.pairs) console.log(`${p.name}: ${p.ratio}:1`);
  } catch (e) {
    console.error(/** @type {Error} */ (e).message);
    process.exit(1);
  }
}
