import { describe, expect, it } from 'vitest';
import { hiddenCounts } from './pagination';

describe('hiddenCounts', () => {
  it('finds a count that is not a link, and passes one that is', () => {
    expect(hiddenCounts('<p>Red, blue and 12 more</p>')).toHaveLength(1);
    expect(hiddenCounts('<p>Red, blue <a href="/c">and 12 more</a></p>')).toEqual([]);
  });
  it('leaves out the wording of the AI notes, with elements of the same name inside it', () => {
    expect(hiddenCounts('<p><span data-ai-text><span lang="en">Ten apples</span>, <span>and 12 more</span> came.</span></p>')).toEqual([]);
  });
  it('still reads the words of the site around them', () => {
    expect(hiddenCounts('<ul><li><span data-ai-text><span>Apples</span></span></li></ul><p>and 12 more</p>')).toHaveLength(1);
    expect(hiddenCounts('<p><span data-ai-text>Apples</span> and 12 more</p>')).toHaveLength(1);
  });
});
