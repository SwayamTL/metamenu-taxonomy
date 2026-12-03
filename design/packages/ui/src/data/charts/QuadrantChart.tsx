import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { cn } from '../../lib/cn';
import type { ChartColor } from './palette';

export interface QuadrantPoint {
  key: string;
  /** Text next to the circle, when `showLabel` is set and there's room. */
  label: string;
  /** Position across, 0 to 1. */
  x: number;
  /** Value up the y axis (same unit as `yMax`). */
  y: number;
  /** Circle radius in px. */
  radius: number;
  color: ChartColor;
  /** Hover text with the point's numbers. */
  title: string;
  showLabel?: boolean;
  /** Where the circle links to (e.g. the category's page). Without one the circle is decoration. */
  href?: string;
}

/** Props for a circle's link; spread them onto your router's `Link` in `renderLink`. */
export interface QuadrantLinkProps {
  className: string;
  style: CSSProperties;
  title: string;
  'aria-label': string;
}

export interface QuadrantNote {
  title: string;
  text: string;
}

export interface QuadrantChartProps {
  /** Most important first: labels are placed in this order, and later ones give way. */
  points: QuadrantPoint[];
  /** Top of the y axis. The y axis is a square-root scale, so small values stay apart. */
  yMax: number;
  /** y labels, e.g. [80000, 60000, 40000, 20000, 0]. */
  yTicks: number[];
  formatY: (value: number) => string;
  /** x labels as fractions, e.g. [0, 0.25, 0.5, 0.75, 1]. */
  xTicks: number[];
  formatX: (value: number) => string;
  /** Dashed lines that split the plot into quadrants. */
  xDivider?: number;
  yDivider?: number;
  /** A note in each quadrant, e.g. "Grow here", set beside the vertical divider (or in the corners). */
  quadrants?: {
    topLeft?: QuadrantNote;
    topRight?: QuadrantNote;
    bottomLeft?: QuadrantNote;
    bottomRight?: QuadrantNote;
  };
  height?: number;
  /** Render a circle's link, e.g. with a router `Link`. Defaults to `<a href>`. */
  renderLink?: (point: QuadrantPoint, props: QuadrantLinkProps) => ReactNode;
  'aria-label': string;
  className?: string;
}

/** Rough label size in px: 12.5px text averages about 7px a character. */
const CHAR_W = 7;
const LABEL_H = 16;
const LABEL_GAP = 6;
/** Room a quadrant note takes, and how far it sits from the divider and the plot's edge. */
const NOTE_W = 190;
const NOTE_H = 40;
const NOTE_OFFSET = 12;
const NOTE_INSET = 10;

export interface LabelBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
const overlaps = (a: LabelBox, b: LabelBox) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

export interface LabelPlacementInput {
  key: string;
  label: string;
  /** Centre in px from the plot's left and top. */
  cx: number;
  cy: number;
  radius: number;
}

/**
 * Which labels fit, and on which side of their circle. Points are tried in the order given (put the
 * most important first): right of the circle, then left. A label that would overlap one already
 * placed, a `blocked` box (the quadrant notes) or the plot's edge is left out; hovering its circle
 * still names it.
 */
export function placeLabels(
  points: LabelPlacementInput[],
  width: number,
  height: number,
  blocked: LabelBox[] = [],
): Map<string, 'left' | 'right'> {
  const taken = [...blocked];
  const placed = new Map<string, 'left' | 'right'>();
  for (const p of points) {
    const w = p.label.length * CHAR_W;
    const top = p.cy - LABEL_H / 2;
    const bottom = p.cy + LABEL_H / 2;
    const near = p.radius + LABEL_GAP;
    const sides = {
      right: { left: p.cx + near, right: p.cx + near + w, top, bottom },
      left: { left: p.cx - near - w, right: p.cx - near, top, bottom },
    };
    for (const side of ['right', 'left'] as const) {
      const box = sides[side];
      const inside = box.left >= 0 && box.right <= width && box.top >= 0 && box.bottom <= height;
      if (inside && !taken.some((t) => overlaps(t, box))) {
        taken.push(box);
        placed.set(p.key, side);
        break;
      }
    }
  }
  return placed;
}

type Corner = 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight';
const corners: Corner[] = ['topLeft', 'topRight', 'bottomLeft', 'bottomRight'];

/**
 * Where each quadrant note goes, in px. Beside the vertical divider, and for the bottom quadrants
 * just under the horizontal one, when there are dividers: data tends to bunch up at the plot's edges
 * (a 0% or 100% share, little traffic), not at the splits.
 */
function noteBox(
  corner: Corner,
  width: number,
  height: number,
  divider: number | null,
  yDivider: number | null,
): LabelBox {
  const left = corner.endsWith('Left');
  const top = corner.startsWith('top');
  const y = top
    ? { top: 0, bottom: NOTE_INSET + NOTE_H }
    : yDivider !== null
      ? { top: yDivider, bottom: yDivider + NOTE_INSET + NOTE_H }
      : { top: height - NOTE_INSET - NOTE_H, bottom: height };
  if (divider === null) {
    return left ? { left: 0, right: NOTE_W, ...y } : { left: width - NOTE_W, right: width, ...y };
  }
  return left
    ? { left: divider - NOTE_OFFSET - NOTE_W, right: divider - NOTE_OFFSET, ...y }
    : { left: divider + NOTE_OFFSET, right: divider + NOTE_OFFSET + NOTE_W, ...y };
}

/**
 * Scatter of circles over four quadrants (`.plot` on the All categories board). Circles are drawn
 * biggest first and see-through, so small ones and the text behind stay visible; labels go on top
 * and give way when they'd collide (see `placeLabels`). Circles with an `href` are links (Tab
 * reaches them; their name says the numbers); without one the plot is one image for screen readers.
 */
export function QuadrantChart({
  points,
  yMax,
  yTicks,
  formatY,
  xTicks,
  formatX,
  xDivider,
  yDivider,
  quadrants,
  height = 340,
  renderLink,
  className,
  ...props
}: QuadrantChartProps) {
  const yPct = (v: number) => (1 - Math.sqrt(Math.max(0, Math.min(v, yMax)) / (yMax || 1))) * 100;
  const xPct = (v: number) => Math.max(0, Math.min(1, v)) * 100;
  const sorted = [...points].sort((a, b) => b.radius - a.radius);

  // Label placement needs the plot's width in px; until it's measured, assume a typical one.
  const plotRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(960);
  useLayoutEffect(() => {
    const el = plotRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width > 0) setWidth(entry.contentRect.width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const divider = xDivider === undefined ? null : (xPct(xDivider) / 100) * width;
  const yDividerPx = yDivider === undefined ? null : (yPct(yDivider) / 100) * height;
  const shownNotes = corners.filter((c) => quadrants?.[c]);
  const sides = useMemo(
    () =>
      placeLabels(
        points
          .filter((p) => p.showLabel)
          .map((p) => ({
            key: p.key,
            label: p.label,
            cx: (xPct(p.x) / 100) * width,
            cy: (yPct(p.y) / 100) * height,
            radius: p.radius,
          })),
        width,
        height,
        shownNotes.map((c) => noteBox(c, width, height, divider, yDividerPx)),
      ),
    // xPct/yPct only depend on yMax; shownNotes on quadrants.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [points, width, height, yMax, quadrants, divider, yDividerPx],
  );

  /** A note's CSS position: beside the dividers, or in its corner (same places as `noteBox`). */
  const noteStyle = (corner: Corner): CSSProperties => {
    const left = corner.endsWith('Left');
    const y = corner.startsWith('top')
      ? { top: NOTE_INSET }
      : yDivider !== undefined
        ? { top: `calc(${yPct(yDivider)}% + ${NOTE_INSET}px)` }
        : { bottom: NOTE_INSET };
    if (xDivider === undefined) return { ...y, ...(left ? { left: 12 } : { right: 12 }) };
    const at = xPct(xDivider);
    return left
      ? { ...y, right: `calc(${100 - at}% + ${NOTE_OFFSET}px)` }
      : { ...y, left: `calc(${at}% + ${NOTE_OFFSET}px)` };
  };

  return (
    <div className={cn('flex gap-3', className)}>
      <div
        aria-hidden
        className="relative w-12 shrink-0 text-caption text-muted"
        style={{ height }}
      >
        {yTicks.map((t) => (
          <span
            key={t}
            className="absolute right-0 -translate-y-1/2 tabular-nums"
            style={{ top: `${yPct(t)}%` }}
          >
            {formatY(t)}
          </span>
        ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2.5">
        <div
          ref={plotRef}
          // A group when its circles are links (an image can't hold focusable content).
          role={points.some((p) => p.href) ? 'group' : 'img'}
          aria-label={props['aria-label']}
          className="relative border-b border-l border-line-strong"
          style={{ height }}
        >
          {xDivider !== undefined && (
            <div
              aria-hidden
              className="absolute inset-y-0 w-0 border-l border-dashed border-chart-bar"
              style={{ left: `${xPct(xDivider)}%` }}
            />
          )}
          {yDivider !== undefined && (
            <div
              aria-hidden
              className="absolute inset-x-0 h-0 border-t border-dashed border-chart-bar"
              style={{ top: `${yPct(yDivider)}%` }}
            />
          )}
          {shownNotes.map((c) => (
            <span
              key={c}
              aria-hidden
              className={cn(
                'pointer-events-none absolute flex w-max flex-col gap-0.5 text-caption text-muted',
                c.endsWith('Left') && xDivider !== undefined && 'items-end text-right',
                c.endsWith('Right') && xDivider === undefined && 'items-end text-right',
              )}
              style={noteStyle(c)}
            >
              <b className="text-[12.5px] font-semibold text-ink-3">{quadrants![c]!.title}</b>
              {quadrants![c]!.text}
            </span>
          ))}
          {sorted.map((p) => {
            const style: CSSProperties = {
              left: `${xPct(p.x)}%`,
              top: `${yPct(p.y)}%`,
              width: p.radius * 2,
              height: p.radius * 2,
              borderColor: p.color,
              background: `color-mix(in srgb, ${p.color} 18%, transparent)`,
            };
            const className =
              'absolute box-border block -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px]';
            if (!p.href) {
              return (
                <span key={p.key} aria-hidden title={p.title} className={className} style={style} />
              );
            }
            const linkProps: QuadrantLinkProps = {
              className: cn(
                className,
                // The focus ring is the global :focus-visible one (styles/base.css).
                'cursor-pointer hover:z-10 hover:border-2 focus-visible:z-10',
              ),
              style,
              title: p.title,
              'aria-label': p.title,
            };
            return (
              <span key={p.key} className="contents">
                {renderLink ? renderLink(p, linkProps) : <a href={p.href} {...linkProps} />}
              </span>
            );
          })}
          {/* Labels last, so no circle covers them. */}
          {sorted.map((p) => {
            const side = sides.get(p.key);
            if (!side) return null;
            return (
              <span
                key={p.key}
                aria-hidden
                className="pointer-events-none absolute -translate-y-1/2 text-[12.5px] whitespace-nowrap text-ink-2"
                style={{
                  top: `${yPct(p.y)}%`,
                  textShadow:
                    '0 0 2px var(--color-surface), 0 0 4px var(--color-surface), 0 0 6px var(--color-surface)',
                  ...(side === 'left'
                    ? { right: `${100 - xPct(p.x)}%`, marginRight: p.radius + LABEL_GAP }
                    : { left: `${xPct(p.x)}%`, marginLeft: p.radius + LABEL_GAP }),
                }}
              >
                {p.label}
              </span>
            );
          })}
        </div>
        <div aria-hidden className="relative h-4 text-caption text-muted">
          {xTicks.map((t, i) => (
            <span
              key={t}
              className={cn(
                'absolute whitespace-nowrap tabular-nums',
                i > 0 && i < xTicks.length - 1 && '-translate-x-1/2',
              )}
              style={
                i === 0
                  ? { left: 0 }
                  : i === xTicks.length - 1
                    ? { right: 0 }
                    : { left: `${xPct(t)}%` }
              }
            >
              {formatX(t)}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
