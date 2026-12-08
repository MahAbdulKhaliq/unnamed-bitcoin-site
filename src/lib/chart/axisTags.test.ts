import { expect, test } from 'vitest';
import { stack } from './axisTags.ts';

test('tags far apart stay where they are', () => {
  expect(stack([20, 100, 200], 18, 0, 300)).toEqual([20, 100, 200]);
});

test('overlapping tags stack downwards in order, each a tag height apart', () => {
  expect(stack([100, 105, 110], 18, 0, 300)).toEqual([100, 118, 136]);
});

test('a stack that would leave the plot settles upwards from the bottom edge', () => {
  expect(stack([290, 292, 295], 18, 0, 300)).toEqual([255, 273, 291]);
});

test('a tag past the top edge is kept inside', () => {
  expect(stack([2], 18, 0, 300)).toEqual([9]);
});
