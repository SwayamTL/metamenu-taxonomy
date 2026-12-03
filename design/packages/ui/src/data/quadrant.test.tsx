import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QuadrantChart, placeLabels } from './charts/QuadrantChart';

const point = (key: string, cx: number, cy: number, label = 'Label') => ({
  key,
  label,
  cx,
  cy,
  radius: 8,
});

describe('placeLabels', () => {
  it('puts a label right of its circle, or left when the right side is out of the plot', () => {
    const sides = placeLabels([point('a', 100, 100), point('b', 990, 200)], 1000, 400);
    expect(sides.get('a')).toBe('right');
    expect(sides.get('b')).toBe('left');
  });

  it('tries the other side on a collision, and drops the label when both sides are taken', () => {
    const sides = placeLabels(
      [point('a', 300, 100), point('b', 310, 102), point('c', 305, 98)],
      1000,
      400,
    );
    expect(sides.get('a')).toBe('right');
    expect(sides.get('b')).toBe('left');
    expect(sides.has('c')).toBe(false);
  });

  it('keeps labels clear of blocked boxes such as the quadrant notes', () => {
    const note = { left: 0, right: 200, top: 0, bottom: 50 };
    expect(placeLabels([point('a', 20, 20)], 1000, 400, [note]).has('a')).toBe(false);
    expect(placeLabels([point('a', 20, 20)], 1000, 400).get('a')).toBe('right');
  });
});

describe('QuadrantChart', () => {
  it('is one labelled image with the quadrant notes inside', () => {
    render(
      <QuadrantChart
        aria-label="Categories by share"
        points={[
          {
            key: 'a',
            label: 'Air Fryers',
            x: 0.3,
            y: 5000,
            radius: 9,
            color: 'red',
            title: 'Air Fryers',
            showLabel: true,
          },
        ]}
        yMax={10000}
        yTicks={[10000, 0]}
        formatY={String}
        xTicks={[0, 1]}
        formatX={(v) => `${v * 100}%`}
        quadrants={{ topLeft: { title: 'Grow here', text: 'Big market' } }}
      />,
    );
    const img = screen.getByRole('img', { name: 'Categories by share' });
    expect(img).toHaveTextContent('Grow here');
    expect(img).toHaveTextContent('Air Fryers');
  });
});
