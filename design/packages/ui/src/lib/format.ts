/** Typographic minus sign, used for negative numbers throughout the design. */
export const MINUS = '−';

const intl = new Intl.NumberFormat('en-US');

/** 22831 → "22,831" */
export function formatNumber(value: number, fractionDigits?: number): string {
  if (fractionDigits === undefined) return intl.format(value).replace('-', MINUS);
  return value
    .toLocaleString('en-US', {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    })
    .replace('-', MINUS);
}

/** 465300 → "465.3K", 2000 → "2K", 81964259 → "82M". */
export function formatCompact(value: number, fractionDigits = 1): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? MINUS : '';
  const units: Array<[number, string]> = [
    [1e9, 'B'],
    [1e6, 'M'],
    [1e3, 'K'],
  ];
  for (const [size, suffix] of units) {
    if (abs >= size) {
      const scaled = (abs / size).toFixed(fractionDigits).replace(/\.0+$/, '');
      return `${sign}${scaled}${suffix}`;
    }
  }
  return `${sign}${intl.format(abs)}`;
}

/** Signed integer with thousands separators: −16520 → "−16,520", 300 → "+300". */
export function formatSigned(value: number): string {
  if (value === 0) return '0';
  return `${value > 0 ? '+' : MINUS}${intl.format(Math.abs(value))}`;
}

/** Signed percentage: 8.8 → "+8.8%", −9.2 → "−9.2%". */
export function formatDelta(percent: number, fractionDigits = 1): string {
  const abs = Math.abs(percent).toFixed(fractionDigits).replace(/\.0+$/, '');
  if (percent === 0) return `${abs}%`;
  return `${percent > 0 ? '+' : MINUS}${abs}%`;
}

/**
 * Shorten long strings (usually URLs) in the middle, keeping both ends readable.
 * "homedepot.com/b/Appliances-Refrigerators-…/N-5yc1vZc3oo"
 */
export function truncateMiddle(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  const head = Math.ceil((maxLength - 1) * 0.45);
  const tail = maxLength - 1 - head;
  return `${text.slice(0, head)}…${text.slice(text.length - tail)}`;
}
