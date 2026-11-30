import { describe, expect, it } from 'vitest';
import {
  MINUS,
  formatCompact,
  formatDelta,
  formatNumber,
  formatSigned,
  truncateMiddle,
} from './format';

describe('format', () => {
  it('formats compact numbers like the design', () => {
    expect(formatCompact(465_300)).toBe('465.3K');
    expect(formatCompact(2_000)).toBe('2K');
    expect(formatCompact(15_700)).toBe('15.7K');
    expect(formatCompact(81_964_259)).toBe('82M');
    expect(formatCompact(950)).toBe('950');
    expect(formatCompact(-79_600)).toBe(`${MINUS}79.6K`);
  });

  it('formats plain and signed numbers with a typographic minus', () => {
    expect(formatNumber(22_831)).toBe('22,831');
    expect(formatNumber(-5)).toBe(`${MINUS}5`);
    expect(formatNumber(18.6, 1)).toBe('18.6');
    expect(formatSigned(-16_520)).toBe(`${MINUS}16,520`);
    expect(formatSigned(300)).toBe('+300');
    expect(formatSigned(0)).toBe('0');
  });

  it('formats deltas', () => {
    expect(formatDelta(8.8)).toBe('+8.8%');
    expect(formatDelta(-9.2)).toBe(`${MINUS}9.2%`);
    expect(formatDelta(13)).toBe('+13%');
  });

  it('truncates in the middle', () => {
    expect(truncateMiddle('short', 10)).toBe('short');
    const out = truncateMiddle('homedepot.com/b/Appliances-Refrigerators-French-Door/N-5yc1vZc3oo', 30);
    expect(out).toHaveLength(30);
    expect(out.startsWith('homedepot.com')).toBe(true);
    expect(out.endsWith('5yc1vZc3oo')).toBe(true);
  });
});
