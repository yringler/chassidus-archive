import { describe, expect, it } from 'vitest';
import { teacherFolderName } from '../src/build';

describe('teacherFolderName', () => {
  it('teacher_folder: the own folder after its parent, the last two levels of folder_path', () => {
    expect(teacherFolderName('Tanya/Likutei Amarim/Perek 29')).toBe('Likutei Amarim / Perek 29');
    expect(teacherFolderName('תרס"ו - נייאק - אידיש/יום טוב')).toBe('תרס"ו - נייאק - אידיש / יום טוב');
    expect(teacherFolderName('שונות')).toBe('שונות');
  });
  it('the root folder has no name', () => {
    expect(teacherFolderName('')).toBeNull();
  });
});
