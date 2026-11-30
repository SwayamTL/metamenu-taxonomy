# @metamenu/ui

The Metamenu design system: design tokens and reusable React components, built with Tailwind v4 and Radix.

Everything is exported from one entry point:

```tsx
import { Button, Card, Table, LineChart } from '@metamenu/ui';
```

Styles are imported once per app, in the app's main CSS file (see `apps/web/src/index.css`):

```css
@import '@metamenu/ui/styles.css';
@source './'; /* so Tailwind also generates classes used by the app itself */
```

## Tokens

All visual values live in [`src/styles/tokens.css`](src/styles/tokens.css), and Tailwind turns each one into utility classes. To change a colour, size or radius everywhere, change the token, not the components.

| Group | Examples | Use for |
|---|---|---|
| Brand | `brand`, `brand-hover`, `brand-soft`, `brand-wash` | Primary actions, "you" in comparisons, selection |
| Ink | `ink`, `ink-2` … `ink-4`, `muted`, `subtle` | Text, strongest to weakest |
| Lines | `line-strong`, `line`, `line-soft`, `line-faint` | Borders and dividers |
| Surfaces | `surface`, `surface-hover`, `canvas`, `well`, `sunken` | Backgrounds |
| Status | `success`/`success-fg`, `warning`/`warning-fg`, `danger`/`danger-fg`, `info`/`info-fg`, `neutral`/`neutral-fg` | Soft background plus matching text colour |
| Charts | `chart-1` … `chart-6`, `chart-bar` | Series colours. Use `chartPalette` in code. |
| Type | `text-display`, `text-heading`, `text-title`, `text-body`, `text-small`, `text-caption`, `text-metric*` | Font sizes. `tracking-display`, `tracking-metric` for headings and numbers |
| Radius | `rounded-sm` (8), `rounded-md` (10), `rounded-lg` (12), `rounded-xl` (14), `rounded-2xl` (18), `rounded-3xl` (20) | Controls → inputs → tiles → cards → main panel |
| Shadow | `shadow-xs`, `shadow-card`, `shadow-tile`, `shadow-panel`, `shadow-button`, `shadow-pop` | Elevation |

**Brand colour.** Everything brand-coloured derives from `--color-brand`. Changing that one value retints the app.

**Numbers.** Use `tabular-nums` for figures in tables and tiles. Use the helpers in `lib/format.ts` (`formatNumber`, `formatCompact`, `formatSigned`, `formatDelta`, `truncateMiddle`). They use a real minus sign (−), as the design does.

## Conventions

- **No raw colours.** Use token classes (`text-muted`) or `var(--color-…)`. Lint fails on hex values in `apps/`.
- **Links styled as buttons, nav items or crumbs** use `asChild` with the router's `Link`:
  ```tsx
  <Button asChild size="sm"><Link to="/plan">Open</Link></Button>
  <NavItem asChild icon={<Users size={18} aria-hidden />}><NavLink to="/competitors">Competitors</NavLink></NavItem>
  ```
- **Colour by meaning, not by name.** Generic components take a `tone` (`neutral`, `success`, `warning`, `danger`, `info`, `brand`). Metamenu vocabulary has its own components (`RankingStatusPill status="potential"`), so labels and colours stay consistent everywhere.
- **Toggles expose state.** `Button pressed`, `PlanToggleButton`, `SelectableCard selected` and `ChartLegend onToggle` all set `aria-pressed`. Don't fake a toggle with colour alone.
- **Icon-only buttons need a label.** `IconButton` requires `aria-label`. Decorative icons get `aria-hidden`.
- **Icons** come from `lucide-react`, at size 16 in buttons and 18 in the sidebar, with stroke 1.6–1.75.
- **Extend with `className`.** Every component accepts `className`, merged with `cn()` so your classes win. Use it for layout (width, grid placement), not to restyle colours.

## Components

Each component has stories in Storybook with a props table, and a specimen on the app's `/design-system` page.

### Primitives

| Component | Use it for |
|---|---|
| `Button` | Actions. `variant`: `primary`, `secondary` (default), `ghost`, `text`. `size`: `sm`, `md`, `lg`. `pressed` makes it a toggle with the green "added" style. |
| `IconButton` | Icon-only actions (remove, open, switch). Sizes `xs`–`lg`, `variant="outline"`. |
| `Pill` | Short status labels. `tone`, `variant` (`soft`, `outline`), `size`. |
| `StatusChip` | To do / In progress / Done. Pass `onStatusChange` to make it cycle on click. |
| `Tooltip`, `InfoTip` | Explanations on hover and focus. `InfoTip` is the small "i" next to metric labels. |
| `SegmentedControl` | Pick one of a few options: filters, ranges, "Share / Traffic". |
| `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent` | Switching between sections of a page. |
| `Switch` | On/off settings with a visible label. |
| `TextField` | Text input with label (can be visually hidden), icon, two sizes. |
| `Avatar`, `AvatarStack` | Project initials and competitor markers. |
| `Breadcrumb`, `BreadcrumbItem` | Page-header trail ("Appliances › Refrigerators"). |
| `PathCrumbs` | Category path as chips ("Home / Appliances / …"). |
| `Mono`, `CodeBlock` | URLs and schema names in monospace. Code panel with a copy button. |
| `Truncate`, `SubText`, `VisuallyHidden`, `Spinner` | Ellipsis (1–3 lines), muted second line, screen-reader-only text, loading. |

### Layout

| Component | Use it for |
|---|---|
| `AppShell` | The page frame: grey canvas, 256px sidebar, white main panel. |
| `SidebarBrand`, `ProjectSwitcher`, `NavSection`, `NavItem` | The sidebar parts. See `apps/web/src/layout/AppLayout.tsx` for how they're assembled. |
| `TreeNav` | Expandable category tree with keyboard support. Takes `nodes`, `selectedId`, `expandedIds`, and `renderLink` for router links. |
| `PageHeader` | Title, breadcrumb or eyebrow, badge, subtitle, action buttons. `size="lg"` (44px) for section pages, `"md"` (40px) for detail pages. |
| `Card`, `CardHeader` | White content surface. Use `padding="none"` (default) around tables, `"md"` or `"lg"` for free content. |
| `Well`, `Tile` | Grey tray holding raised tiles, e.g. a row of stat tiles. `Well columns={4}`. |
| `Callout` | Highlighted message. `tone="warning"` inline strip, `"neutral"` finding box, `"brand"` recommendation box with `actions`. |
| `SourceFooter` | "Source: DataForSEO, Nov 2026" at the bottom of a page. |

### Data

| Component | Use it for |
|---|---|
| `Table`, `TableHead`, `TableBody`, `TableRow`, `TableHeaderCell`, `TableCell` | Data tables. Set `minWidth` on `Table` for horizontal scroll. Header cells take `info` for a tooltip and `srOnly` for action columns. Rows take `tone`: `selected`, `you`, `review`, `dim`, `detail`. |
| `CellStack`, `TableFooter` | Two-line cells (value plus muted detail or URL). Footer bar under a table. |
| `StatTile`, `Delta` | A labelled metric with optional change (`delta`) or sub-line. Sizes `sm`, `md`, `lg`. |
| `SelectableCard` | A card that toggles a filter or picks an option. |
| `ListRow`, `CheckIcon` | Rows inside a card: checklists, link opportunities, selectable lists. |

### Charts

| Component | Use it for |
|---|---|
| `LineChart` | Trends over time. Multiple series, area fill, dashed lines, hover card, arrow-key reading, and a hidden data table for screen readers. |
| `ChartLegend` | Series key. Pass `onToggle` to make items show/hide buttons. |
| `ComparisonBars` | Compare sites on one metric (name, bar, value). |
| `StackedBar` | Share of a whole, e.g. traffic by page type. |
| `ProgressBar`, `SplitBar`, `BarTrack` | Segmented progress, a thin two-part split, a single bar. |
| `chartPalette` | Chart colours as token references: `chartPalette.brand`, `.slate`, `.silver`… |

### Patterns (Metamenu-specific)

| Component | Use it for |
|---|---|
| `RankingStatusPill`, `ElementStatusPill`, `MatchPill`, `ActionTypePill` | Domain statuses with fixed labels and colours. |
| `BucketCard` | Ranking bucket that doubles as a filter (Category page). |
| `PlanToggleButton` | "Add to plan" ⇄ "In plan". |
| `PageMatchPicker` | Choose a competitor page from candidates or paste a URL. |
| `PathEditor` | Edit, add and remove levels of a category path. |
| `ProposalCard` | Proposed new subcategory with demand and competitors. |

## Accessibility

Built in, so keep it working when composing:

- Tooltips, tabs, switches and segmented controls are Radix-based: keyboard support, focus management, Escape to close.
- `TreeNav` follows the WAI-ARIA tree pattern: one tab stop, arrow keys, Home/End, Enter to open.
- `LineChart` is focusable. Arrow keys read values aloud, and a hidden table holds all the data.
- Every interactive element shows the same focus ring (2px ink outline).
- Motion is turned off under `prefers-reduced-motion`.
