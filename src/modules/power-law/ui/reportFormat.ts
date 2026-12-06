// Text for the validation report's numbers.

/** A log error ln(actual / line) as a signed percent: +12.3% means the actual was 12.3% above the line. */
export const pctFromLog = (logError: number): string => {
  const p = (Math.exp(logError) - 1) * 100;
  return `${p >= 0 ? '+' : '−'}${Math.abs(p).toFixed(1)}%`;
};

/** A mean |log error| as the typical factor off: 0.327 → "×1.39". */
export const factorFromLog = (meanAbs: number | null): string => (meanAbs === null ? '–' : `×${Math.exp(meanAbs).toFixed(2)}`);

/** Signed days: +37, −120. */
export const signedDays = (d: number): string => `${d >= 0 ? '+' : '−'}${Math.abs(d)}`;
