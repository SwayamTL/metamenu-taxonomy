import {
  forwardRef,
  type HTMLAttributes,
  type ReactNode,
  type TdHTMLAttributes,
  type ThHTMLAttributes,
} from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { cn } from '../lib/cn';
import { InfoTip } from '../primitives/Tooltip';
import { Truncate } from '../primitives/Text';

/*
 * Presentational table parts styled like the design's `.tbl`.
 * Sorting/pagination can be layered on later (e.g. TanStack Table) using these parts.
 */

export interface TableProps extends HTMLAttributes<HTMLTableElement> {
  /** Minimum width before the table scrolls horizontally. */
  minWidth?: number;
  /** Fixed layout keeps columns stable; pass a `<colgroup>` to size them. */
  layout?: 'fixed' | 'auto';
}

export const Table = forwardRef<HTMLTableElement, TableProps>(function Table(
  { minWidth, layout = 'fixed', className, style, ...props },
  ref,
) {
  return (
    <div className="overflow-x-auto">
      <table
        ref={ref}
        style={{ minWidth, ...style }}
        className={cn(
          'w-full border-collapse text-body',
          layout === 'fixed' ? 'table-fixed' : 'table-auto',
          className,
        )}
        {...props}
      />
    </div>
  );
});

export function TableHead({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={className} {...props} />;
}

export function TableBody({
  className,
  hoverable = true,
  ...props
}: HTMLAttributes<HTMLTableSectionElement> & { hoverable?: boolean }) {
  return (
    <tbody
      className={cn(
        '[&>tr:first-child>td]:border-t-0',
        hoverable && '[&>tr:hover>td]:bg-surface-hover',
        className,
      )}
      {...props}
    />
  );
}

const rowVariants = cva('', {
  variants: {
    tone: {
      default: '',
      /** Highlighted row, e.g. your own site in a comparison. */
      selected: '[&>td]:bg-brand-wash',
      /** Your page in a list of matches. */
      you: '[&>td]:bg-brand-faint',
      /** Needs a decision. */
      review: '[&>td]:bg-warning-wash',
      /** Excluded: struck through and greyed. */
      dim: '[&>td]:text-subtle [&>td.dim-strike]:line-through [&>td_.dim-strike]:line-through',
      /** Expanded detail row under another row. */
      detail: '[&>td]:bg-surface-hover [&>td]:pt-1 hover:[&>td]:bg-surface-hover',
    },
  },
  defaultVariants: { tone: 'default' },
});

export interface TableRowProps
  extends HTMLAttributes<HTMLTableRowElement>,
    VariantProps<typeof rowVariants> {}

export function TableRow({ tone, className, ...props }: TableRowProps) {
  return <tr className={cn(rowVariants({ tone }), className)} {...props} />;
}

const alignClass = {
  left: 'text-left',
  right: 'text-right',
  center: 'text-center',
} as const;

type Align = keyof typeof alignClass;

export interface TableHeaderCellProps extends ThHTMLAttributes<HTMLTableCellElement> {
  align?: Align;
  /** Explains the column with an info tooltip. */
  info?: string;
  /** Hide the visible label (still read by screen readers), e.g. for action columns. */
  srOnly?: boolean;
}

export function TableHeaderCell({
  align = 'left',
  info,
  srOnly,
  className,
  children,
  ...props
}: TableHeaderCellProps) {
  return (
    <th
      scope="col"
      className={cn(
        'whitespace-nowrap border-b-[1.5px] border-line-strong bg-surface px-3.5 py-3.5 text-label font-semibold text-ink-2',
        'first:pl-6 last:pr-6',
        alignClass[align],
        className,
      )}
      {...props}
    >
      {srOnly ? (
        <span className="sr-only">{children}</span>
      ) : info ? (
        <span
          className={cn('inline-flex items-center gap-1.5', align === 'right' && 'justify-end')}
        >
          {children}
          <InfoTip content={info} size={13} align={align === 'right' ? 'end' : 'center'} />
        </span>
      ) : (
        children
      )}
    </th>
  );
}

export type SortDirection = 'asc' | 'desc';

export interface SortableHeaderCellProps extends Omit<TableHeaderCellProps, 'srOnly'> {
  /** This column's current sort, or undefined when the table is sorted by another column. */
  sort?: SortDirection;
  /** Called when the header is clicked. The caller decides the next direction. */
  onSort: () => void;
  /** Show a faint ⇅ while unsorted, hinting that the column can be sorted. */
  showUnsorted?: boolean;
  /** Before the label, e.g. a `SiteDot`. */
  leading?: ReactNode;
}

/**
 * Column header that sorts the table (`.sortbtn`). Sets `aria-sort` on the sorted column and
 * puts a real button in the header, so it works with the keyboard.
 */
export function SortableHeaderCell({
  sort,
  onSort,
  showUnsorted,
  leading,
  align = 'left',
  info,
  className,
  children,
  ...props
}: SortableHeaderCellProps) {
  const Icon = sort === 'asc' ? ArrowUp : sort === 'desc' ? ArrowDown : ArrowUpDown;
  return (
    <th
      scope="col"
      aria-sort={sort === 'asc' ? 'ascending' : sort === 'desc' ? 'descending' : undefined}
      className={cn(
        'whitespace-nowrap border-b-[1.5px] border-line-strong bg-surface px-3.5 py-3.5 text-label font-semibold text-ink-2',
        'first:pl-6 last:pr-6',
        alignClass[align],
        className,
      )}
      {...props}
    >
      <span
        className={cn('inline-flex items-center gap-1.5', align === 'right' && 'justify-end')}
      >
        <button
          type="button"
          onClick={onSort}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xs font-semibold hover:text-ink"
        >
          {leading}
          {children}
          <Icon
            size={12}
            aria-hidden
            className={cn('shrink-0 text-muted', !sort && !showUnsorted && 'invisible')}
          />
        </button>
        {info && <InfoTip content={info} size={13} align={align === 'right' ? 'end' : 'center'} />}
      </span>
    </th>
  );
}

export interface TableCellProps extends TdHTMLAttributes<HTMLTableCellElement> {
  align?: Align;
  /** Tabular figures for numbers. Implied by `align="right"`. */
  numeric?: boolean;
  /** Strike this cell's text through when its row has `tone="dim"`. */
  strikeWhenDim?: boolean;
}

export function TableCell({
  align = 'left',
  numeric,
  strikeWhenDim,
  className,
  ...props
}: TableCellProps) {
  return (
    <td
      className={cn(
        'border-t border-line-faint px-3.5 py-4 align-middle transition-colors',
        'first:pl-6 last:pr-6',
        alignClass[align],
        (numeric || align === 'right') && 'tabular-nums',
        strikeWhenDim && 'dim-strike',
        className,
      )}
      {...props}
    />
  );
}

export interface CellStackProps {
  /** Main value. Strings are truncated with a title. */
  primary: ReactNode;
  /** Muted second line. */
  secondary?: ReactNode;
  /** Muted line above the main value, e.g. the parent category. */
  overline?: ReactNode;
  /** Render the secondary line in mono (URLs). */
  monoSecondary?: boolean;
  primaryClassName?: string;
  className?: string;
}

/** Two-line cell: value plus muted detail (`.trunc` + `.sub`). */
export function CellStack({
  primary,
  secondary,
  overline,
  monoSecondary,
  primaryClassName,
  className,
}: CellStackProps) {
  return (
    <div className={cn('min-w-0', className)}>
      {overline !== undefined && (
        <span className="mb-1 block truncate text-caption text-muted">{overline}</span>
      )}
      {typeof primary === 'string' ? (
        <Truncate className={cn('dim-strike', primaryClassName)}>{primary}</Truncate>
      ) : (
        <div className={cn('dim-strike min-w-0', primaryClassName)}>{primary}</div>
      )}
      {secondary !== undefined && (
        <span
          title={typeof secondary === 'string' ? secondary : undefined}
          className={cn(
            'mt-1 block truncate text-caption text-muted',
            monoSecondary && 'font-mono',
          )}
        >
          {secondary}
        </span>
      )}
    </div>
  );
}

const siteValueTone = {
  default: 'text-ink-3',
  /** The row's winner: bold. */
  winner: 'font-semibold text-ink',
  /** Nothing to compare, e.g. "No page". */
  empty: 'italic text-subtle',
  /** A problem, e.g. "Not ranking". */
  danger: 'text-small font-medium text-danger-fg',
  /** Not collected, e.g. "No data". */
  muted: 'text-subtle',
} as const;

export interface SiteValueCellProps extends Omit<TableCellProps, 'children'> {
  /** The site's colour; tints the cell when it's the row's winner. */
  color: string;
  /** This site has the most in the row: tinted background, bold value, and said to screen readers. */
  winner?: boolean;
  /** Main line: a number, or a word like "No page". */
  value: ReactNode;
  /** How the main line reads. Defaults to `winner` for winners, else `default`. */
  tone?: Exclude<keyof typeof siteValueTone, 'winner'>;
  /** Muted second line, e.g. "41 pages" or "Not collected". Ignored when `link` is set. */
  sub?: ReactNode;
  /** Second line as a link to the site's page, opening in a new tab. */
  link?: { href: string; text: string; title?: string; siteName: string };
  /** Muted line under the link, e.g. "+65 pages · 1.2K in all". */
  note?: ReactNode;
  /** A small label before the value, e.g. "Filter" for a filtered page. */
  tag?: string;
}

/**
 * One site's figure in a comparison row (Category and Subcategory tables): value on top,
 * detail or link below, and a tint in the site's colour on the row's winner.
 */
export function SiteValueCell({
  color,
  winner,
  value,
  tone,
  sub,
  link,
  note,
  tag,
  align = 'right',
  className,
  style,
  ...props
}: SiteValueCellProps) {
  return (
    <TableCell
      align={align}
      className={className}
      style={{
        ...(winner && {
          backgroundColor: `color-mix(in srgb, ${color} 9%, var(--color-surface))`,
        }),
        ...style,
      }}
      {...props}
    >
      <span
        className={cn(
          'block truncate text-[14.5px] tabular-nums',
          siteValueTone[tone ?? (winner ? 'winner' : 'default')],
        )}
      >
        {tag && (
          <span className="mr-1.5 inline-block rounded-sm border border-line px-1 align-middle text-[11px] leading-4 font-normal text-muted">
            {tag}
          </span>
        )}
        {value}
        {winner && <span className="sr-only"> (most traffic)</span>}
      </span>
      {link ? (
        <a
          href={link.href}
          target="_blank"
          rel="noopener noreferrer"
          title={link.title ?? link.href}
          className="mt-1 block truncate font-mono text-caption text-muted underline decoration-line-strong underline-offset-2 hover:text-ink hover:decoration-ink"
        >
          {link.text}
          <span className="sr-only">, opens the {link.siteName} page in a new tab</span>
        </a>
      ) : (
        sub !== undefined && (
          <span className="mt-1 block truncate text-caption text-muted tabular-nums">{sub}</span>
        )
      )}
      {note !== undefined && (
        <span className="mt-0.5 block truncate text-caption text-muted tabular-nums">{note}</span>
      )}
    </TableCell>
  );
}

/** Bar under a table: "12 of 52" on the left, a link on the right. */
export function TableFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 border-t border-line-faint px-6 py-4 text-small',
        className,
      )}
      {...props}
    />
  );
}
