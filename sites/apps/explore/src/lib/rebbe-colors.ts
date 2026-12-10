/**
 * The rebbes' chart colours, in the rebbes' `ord` order (Alter Rebbe first): one categorical
 * order for every view that colours by rebbe (Seforim, Speaker, Timeline). Tokens of the bright
 * palette, chosen so neighbours stay apart for colour-blind readers: validated with the dataviz
 * skill's `validate_palette.js` on both explore surfaces (dark #0d0f1e, light #f7f5ff):
 * adjacent-pair CVD ΔE ≥ 22.9 (deutan), tritan ≥ 12.1, normal-vision ΔE ≥ 25.9, lightness and
 * chroma inside the band. On the light surface indigo-60, blue-60 and yellow-60 are 2.8:1, so
 * every chart that uses them has a legend with names and a table view. Pink stays the selection
 * colour; gray is "no rebbe". The old order (red → purple around the wheel) put orange next to
 * yellow at ΔE 1.5 for deutan vision.
 */
export const REBBE_TOKENS = ['green-50', 'indigo-60', 'red-50', 'blue-60', 'orange-50', 'purple-50', 'yellow-60'] as const;

/** The CSS colour of the rebbe at `k` (0-based, `ord` order); gray past the seventh or for -1. */
export function rebbeColor(k: number): string {
  const t = k >= 0 ? REBBE_TOKENS[k] : undefined;
  return `var(--wa-color-${t ?? 'gray-60'})`;
}
