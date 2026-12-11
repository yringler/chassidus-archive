/**
 * Browse: the parts of one class folded under one row.
 *
 * Many recordings are one shiur in parts ("המשך תרס"ו ד"ה החודש – חלק א'", "– חלק ב'", …). The
 * data records that: each such shiur is a unit (class) of `units.json`, from the otzer
 * `shiur_id` or the HM category, and the index gives each row its first unit (`u`). Inside a
 * group of the list, rows of one unit fold into a collapsed row that opens on its own.
 */
import type { UnitId } from '@tlt/data/types';

export interface Parts {
  /** Unique within one list (the caller's prefix and the unit). */
  key: string;
  uid: UnitId;
  /** Its rows, in the list's order. */
  rows: number[];
}

/**
 * The rows of one group with the rows of each unit (two or more of them in the group) folded
 * into a `Parts` at the place of its first row; the rows keep the list's order. A group that
 * would fold into a single entry is returned as it is: its heading already names it.
 */
export function foldParts(rows: readonly number[], unitOf: (o: number) => UnitId | null | undefined, prefix = ''): (number | Parts)[] {
  const by = new Map<UnitId, Parts>();
  for (const o of rows) {
    const uid = unitOf(o);
    if (uid == null) continue;
    const p = by.get(uid);
    if (p) p.rows.push(o);
    else by.set(uid, { key: `${prefix}:${uid}`, uid, rows: [o] });
  }
  const out: (number | Parts)[] = [];
  const placed = new Set<UnitId>();
  for (const o of rows) {
    const uid = unitOf(o);
    const p = uid == null ? undefined : by.get(uid);
    if (!p || p.rows.length < 2) out.push(o);
    else if (!placed.has(p.uid)) {
      placed.add(p.uid);
      out.push(p);
    }
  }
  return out.length === 1 && rows.length > 1 ? [...rows] : out;
}
