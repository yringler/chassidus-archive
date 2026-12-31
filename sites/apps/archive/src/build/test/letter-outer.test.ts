import { describe, expect, it } from 'vitest';
import type { Subject } from '@tlt/data/types';
import type { Ctx, Model } from '../contract';
import { letterOuter } from '../../pages/a2/list';

const subjects = (labels: string[]): Model => ({ subjects: labels.map((label_he, i) => ({ i, sid: `x:${i}`, label_he }) as unknown as Subject) }) as unknown as Model;
const outer = (labels: string[]) => letterOuter({} as Ctx, subjects(labels), labels.map((_, i) => String(i)));

describe('letterOuter', () => {
  it('groups maamarim by the first letter of their names', () => {
    expect(outer(Array.from({ length: 45 }, (_, i) => `${'אבגדה'[i % 5]}${i}`))?.key('1')).toBe('ב');
  });
  it('is not for the chapters of a sefer, though its introductions begin with other letters', () => {
    expect(outer(['שער בלאט', 'הקדמת המלקט', ...Array.from({ length: 45 }, (_, i) => `פרק ${i + 1}`)])).toBeUndefined();
  });
});
