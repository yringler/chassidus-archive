import { describe, expect, it } from 'vitest';
import { classTitle } from '../src/class-title';

describe('classTitle', () => {
  it('parts_prefix: what every part shares, less the part marker otzer puts on part 1', () => {
    const parts = ["המשך תרס\"ו ד\"ה החודש - חלק א'", "המשך תרס\"ו ד\"ה החודש - חלק ב'", "המשך תרס\"ו ד\"ה החודש - חלק ג'"];
    expect(classTitle(parts[0]!, parts)).toEqual({ title: 'המשך תרס"ו ד"ה החודש', method: 'parts_prefix' });
    // otzer writes "-" where the parts have "–".
    expect(classTitle("X ד\"ה Y - חלק א'", ["X ד\"ה Y – חלק א'", "X ד\"ה Y – חלק ב'"]).title).toBe('X ד"ה Y');
    expect(classTitle('Bosi LeGani #1', ['Bosi LeGani #1', 'Bosi LeGani #2']).title).toBe('Bosi LeGani');
    expect(classTitle('Tanya Part 1', ['Tanya Part 1', 'Tanya Part 2']).title).toBe('Tanya');
  });
  it('part1_marker: parts spelled differently, or different maamarim, lose only the part-1 marker', () => {
    expect(classTitle("תניא פרק נ''א - חלק א'", ["תניא פרק נ''א - חלק א'", 'תניא פרק נ"א - חלק ב\''])).toEqual({ title: "תניא פרק נ''א", method: 'part1_marker' });
    // The class title writes '' where part 1 has ".
    expect(classTitle("תניא פרק מ''ט - חלק א'", ['תניא פרק מ"ט - חלק א\'', 'תניא פרק מ"ט - חלק ב\'']).title).toBe("תניא פרק מ''ט");
    expect(classTitle('ספר המאמרים תרנ"ט ד"ה וביום - חלק א\'', ['ספר המאמרים תרנ"ט ד"ה וביום - חלק א\'', 'ספר המאמרים תרנ"ט ד"ה ויהי - חלק א\'']).title).toBe('ספר המאמרים תרנ"ט ד"ה וביום');
  });
  it('source: a title that is not part 1, a one-part class, a title with no part-1 marker', () => {
    expect(classTitle('המשך תרס"ו', ["X - חלק א'", "X - חלק ב'"])).toEqual({ title: 'המשך תרס"ו', method: 'source' });
    expect(classTitle("X - חלק א'", ["X - חלק א'"]).method).toBe('source');
    expect(classTitle('שיעור 1 - בראשית', ['שיעור 1 - בראשית', 'שיעור 2 - נח']).method).toBe('source');
    expect(classTitle("X - חלק ב'", ["X - חלק ב'", 'Y']).method).toBe('source');
  });
});
