import { randomInt, type Rng } from './rng.ts';

/**
 * Draw `draws` resamples of `groups` (each the same size as `groups`, taken with replacement)
 * and apply `statistic` to each. Resample whole cycles, not single points, so a cycle's
 * extremes stay together.
 */
export function bootstrap<G, R>(groups: readonly G[], draws: number, rng: Rng, statistic: (sample: G[]) => R): R[] {
  return Array.from({ length: draws }, () => statistic(Array.from(groups, () => groups[randomInt(rng, groups.length)]!)));
}
