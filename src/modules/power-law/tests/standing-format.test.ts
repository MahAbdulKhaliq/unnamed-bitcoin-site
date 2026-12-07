import { expect, test } from 'vitest';
import { pct, placePair } from '../ui/standing.ts';

test('a share reads 100.0% only when every day counts, and 99.9% just short of it', () => {
  expect(pct({ n: 5985, count: 5983 })).toBe('99.9%');
  expect(pct({ n: 5985, count: 5985 })).toBe('100.0%');
  expect(pct({ n: 5985, count: 4873 })).toBe('81.4%');
  expect(pct({ n: 0, count: 0 })).toBe('n/a');
});

test('two places in one sentence get as many decimals as it takes to read differently', () => {
  // QA's case: 7.7497% today against 7.7466% on the since day.
  expect(placePair(0.077497, 0.077466)).toEqual(['7.750%', '7.747%']);
  expect(placePair(0.0575, 0.0534)).toEqual(['5.8%', '5.3%']);
});
