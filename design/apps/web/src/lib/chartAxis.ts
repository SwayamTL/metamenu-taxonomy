/** Round step sizes, as fractions of a power of ten. */
const STEPS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];

/** The smallest round step that is at least `raw`. */
function niceStep(raw: number): number {
  const mag = 10 ** Math.floor(Math.log10(raw));
  return STEPS.map((f) => f * mag).find((s) => s >= raw - 1e-9)!;
}

/** A y axis with three equal, round steps above zero, top first: [150M, 100M, 50M, 0]. */
export function niceTicks(max: number): number[] {
  if (max <= 0) return [3, 2, 1, 0];
  const step = niceStep(max / 3);
  return [step * 3, step * 2, step, 0];
}

/**
 * Four round ticks that cover `min`..`max` without starting at zero, top first, for metrics that
 * move within a narrow band far from zero (28.6M organic keywords): from zero, the line looks flat.
 */
export function niceRangeTicks(min: number, max: number): number[] {
  if (!(max > min)) {
    const pad = Math.abs(max) * 0.05 || 1;
    return niceRangeTicks(min - pad, max + pad);
  }
  let step = niceStep((max - min) / 3);
  // Widen the step until three of them, from a round start below `min`, reach `max`.
  for (;;) {
    const lo = Math.floor(min / step) * step;
    if (lo + step * 3 >= max - 1e-9) {
      const start = lo < 0 && min >= 0 ? 0 : lo;
      return [start + step * 3, start + step * 2, start + step, start];
    }
    step = niceStep(step * 1.01);
  }
}

/**
 * Ticks for a series: from zero unless every value sits in the top half of the range, where a zero
 * baseline would hide the trend. Top first; the last tick is the axis's bottom.
 */
export function axisFor(values: number[]): number[] {
  const finite = values.filter(Number.isFinite);
  if (!finite.length) return niceTicks(0);
  const min = Math.min(...finite);
  const max = Math.max(...finite);
  return min > max / 2 ? niceRangeTicks(min, max) : niceTicks(max);
}

/** Percent change from the first to the last value; null when it can't be computed. */
export function changeOver(values: number[]): number | null {
  const first = values[0];
  const last = values[values.length - 1];
  if (first === undefined || last === undefined || first === 0) return null;
  return ((last - first) / Math.abs(first)) * 100;
}
