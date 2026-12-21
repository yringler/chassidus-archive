import { describe, expect, it } from 'vitest';
import { relabelOf, teacherFolderName } from '../src/build';

describe('teacherFolderName', () => {
  it('teacher_folder: the own folder after its parent, the last two levels of folder_path', () => {
    expect(teacherFolderName('Tanya/Likutei Amarim/Perek 29')).toBe('Likutei Amarim / Perek 29');
    expect(teacherFolderName('תרס"ו - נייאק - אידיש/יום טוב')).toBe('תרס"ו - נייאק - אידיש / יום טוב');
    expect(teacherFolderName('שונות')).toBe('שונות');
  });
  it("a relabelled folder (overrides.json sets `series`): its own name replaces the path's last level", () => {
    expect(teacherFolderName('Farbrengens secretly recorded by bochurim', 'Farbrengens recorded by his students')).toBe('Farbrengens recorded by his students');
    expect(teacherFolderName('Tanya/Likutei Amarim/Perek 29', 'Perek 29')).toBe('Likutei Amarim / Perek 29');
    expect(teacherFolderName('', 'x')).toBeNull();
  });
  it('relabelOf: only a series overrides.json set', () => {
    expect(relabelOf({ series: 'Farbrengens recorded by his students', overridden_fields: 'collection;series' })).toBe('Farbrengens recorded by his students');
    expect(relabelOf({ series: 'מועדים', overridden_fields: '' })).toBeNull();
    expect(relabelOf({ series: 'מועדים' })).toBeNull();
  });
  it('the root folder has no name', () => {
    expect(teacherFolderName('')).toBeNull();
  });
});
