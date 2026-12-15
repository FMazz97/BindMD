import { describe, expect, it } from 'vitest';
import { countConflicts, merge3 } from '../src/renderer/src/editor/merge3';

const L: [string, string] = ['Mine', 'Disk'];
const base = ['# Title', '', 'one', 'two', 'three', '', 'four'].join('\n');

describe('three-way merge', () => {
  it('takes the changes of both sides when they touch different lines', () => {
    const mine = base.replace('one', 'ONE');
    const theirs = base.replace('four', 'FOUR') + '\nfive';
    expect(merge3(base, mine, theirs, L)).toEqual({ text: ['# Title', '', 'ONE', 'two', 'three', '', 'FOUR', 'five'].join('\n'), conflicts: 0 });
  });
  it('takes the same change once', () => {
    const both = base.replace('two', 'TWO');
    expect(merge3(base, both, both, L).text).toBe(both);
  });
  it('marks the lines changed differently on both sides, keeping the rest merged', () => {
    const mine = base.replace('two', 'two (mine)').replace('# Title', '# My title');
    const theirs = base.replace('two', 'two (disk)');
    const r = merge3(base, mine, theirs, L);
    expect(r.conflicts).toBe(1);
    expect(r.text).toBe(['# My title', '', 'one', '<<<<<<< Mine', 'two (mine)', '=======', 'two (disk)', '>>>>>>> Disk', 'three', '', 'four'].join('\n'));
    expect(countConflicts(r.text)).toBe(1);
  });
  it('a line deleted on one side and changed on the other is a conflict', () => {
    const mine = base.replace('three\n', '');
    const theirs = base.replace('three', 'THREE');
    const r = merge3(base, mine, theirs, L);
    expect(r.conflicts).toBe(1);
    expect(r.text).toContain('<<<<<<< Mine\n=======\nTHREE\n>>>>>>> Disk');
  });
  it('one side unchanged: the other wins', () => {
    const theirs = base + '\nmore';
    expect(merge3(base, base, theirs, L)).toEqual({ text: theirs, conflicts: 0 });
  });
});

describe('lines brought in from the disk', async () => {
  const { changedLines } = await import('../src/renderer/src/editor/imported');
  it('lists the new and changed lines, not the blank ones', () => {
    expect(changedLines('a\n\nb\n\nc', 'a\n\nB\n\nc\n\nd')).toEqual([3, 7]);
    expect(changedLines('a', 'a')).toEqual([]);
  });
});
