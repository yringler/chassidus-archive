/** A fixed-size set of row ordinals, 32 per word. */
export class Bitset {
  readonly w: Uint32Array;
  constructor(readonly n: number, words?: Uint32Array) {
    this.w = words ?? new Uint32Array((n + 31) >>> 5);
  }

  /** Every ordinal in 0..n-1. */
  static all(n: number): Bitset {
    const b = new Bitset(n);
    b.w.fill(0xffffffff);
    if (n & 31) b.w[b.w.length - 1] = (1 << (n & 31)) - 1;
    return b;
  }

  static of(n: number, ordinals: ArrayLike<number>): Bitset {
    const b = new Bitset(n);
    for (let i = 0; i < ordinals.length; i++) b.add(ordinals[i]!);
    return b;
  }

  add(o: number): void {
    this.w[o >>> 5]! |= 1 << (o & 31);
  }

  delete(o: number): void {
    this.w[o >>> 5]! &= ~(1 << (o & 31));
  }

  has(o: number): boolean {
    return (this.w[o >>> 5]! & (1 << (o & 31))) !== 0;
  }

  clone(): Bitset {
    return new Bitset(this.n, this.w.slice());
  }

  /** In place; returns this. */
  and(b: Bitset): this {
    const w = this.w;
    for (let i = 0; i < w.length; i++) w[i]! &= b.w[i]!;
    return this;
  }

  /** In place; returns this. */
  or(b: Bitset): this {
    const w = this.w;
    for (let i = 0; i < w.length; i++) w[i]! |= b.w[i]!;
    return this;
  }

  count(): number {
    let c = 0;
    for (let i = 0; i < this.w.length; i++) c += pop(this.w[i]!);
    return c;
  }

  /** Size of the intersection, without allocating. */
  andCount(b: Bitset): number {
    let c = 0;
    for (let i = 0; i < this.w.length; i++) c += pop(this.w[i]! & b.w[i]!);
    return c;
  }

  /** The ordinals, ascending. */
  toArray(): number[] {
    const out: number[] = [];
    for (let i = 0; i < this.w.length; i++) {
      let x = this.w[i]!;
      while (x) {
        const t = x & -x;
        out.push((i << 5) + 31 - Math.clz32(t));
        x ^= t;
      }
    }
    return out;
  }
}

function pop(x: number): number {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}
