import { describe, expect, it } from 'vitest';
import { classTitle } from '../src/class-title';

describe('classTitle', () => {
  it('drops the part 1 marker that otzer puts in the class title', () => {
    const parts = ["המשך תרס\"ו ד\"ה החודש - חלק א'", "המשך תרס\"ו ד\"ה החודש - חלק ב'", "המשך תרס\"ו ד\"ה החודש - חלק ג'"];
    expect(classTitle(parts[0]!, parts)).toEqual({ title: 'המשך תרס"ו ד"ה החודש', method: 'parts_prefix' });
    // otzer writes "-" where the parts have "–".
    expect(classTitle("X ד\"ה Y - חלק א'", ["X ד\"ה Y – חלק א'", "X ד\"ה Y – חלק ב'"]).title).toBe('X ד"ה Y');
    expect(classTitle('Bosi LeGani #1', ['Bosi LeGani #1', 'Bosi LeGani #2']).title).toBe('Bosi LeGani');
    expect(classTitle('Tanya Part 1', ['Tanya Part 1', 'Tanya Part 2']).title).toBe('Tanya');
  });
  it('keeps a title that is not part 1, a one-part class, and parts that share too little', () => {
    expect(classTitle('המשך תרס"ו', ["X - חלק א'", "X - חלק ב'"])).toEqual({ title: 'המשך תרס"ו', method: 'source' });
    expect(classTitle("X - חלק א'", ["X - חלק א'"]).title).toBe("X - חלק א'");
    expect(classTitle('ספר המאמרים תרנ"ט ד"ה וביום - חלק א\'', ['ספר המאמרים תרנ"ט ד"ה וביום - חלק א\'', 'ספר המאמרים תרנ"ט ד"ה ויהי - חלק א\'']).title).toBe('ספר המאמרים תרנ"ט ד"ה וביום - חלק א\'');
    expect(classTitle('שיעור 1 - בראשית', ['שיעור 1 - בראשית', 'שיעור 2 - נח']).title).toBe('שיעור 1 - בראשית');
  });
});
