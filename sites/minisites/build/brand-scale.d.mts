export declare const TINTS: readonly (readonly [string, number])[];
export interface BrandScale {
  key: string;
  keyTint: string;
  tints: Record<string, string>;
  tokens: { light: Record<string, string>; dark: Record<string, string>; both: Record<string, string> };
  pairs: { name: string; ratio: number }[];
  css: string;
}
export declare function brandScale(key: string): BrandScale;
export declare function contrast(a: string, b: string): number;
