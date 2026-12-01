# Metamenu frontend (design system)

Frontend for the Metamenu taxonomy app: a React design system (`@metamenu/ui`) and the app built from it (`apps/web`). It lives in `design/`, next to the backend at the repo root.

All six screens from the design (Overview, Competitors, Category, Subcategory, Action plan, Page audit) are built and read the FastAPI backend (run it from the repo root; Vite proxies `/api` to `localhost:8000`). Where the data doesn't exist yet (Competitors' page types, the page audit), the screen shows sample data and says so.

## Quick start

Needs Node 22+ and pnpm 11. Everything runs from this `design/` folder.

```bash
cd design
pnpm install
pnpm dev          # app on http://localhost:5173
pnpm storybook    # component docs on http://localhost:6006
```

Every screen lives under its project: `/` opens the first project (`/projects/1`).
Open **http://localhost:5173/projects/1/design-system** to see every component on one page.

## Layout

```
design/
  apps/web/                 The app (Vite + React Router + TanStack Query)
    src/app/                Routes (router.tsx), each screen's code and first data (screens.ts),
                            hover prefetch (prefetch.ts), URL builders (paths.ts), project hooks
    src/api/                Typed API client, generated types, query keys/options, mutations
    src/domain/             Business rules shared by screens: who leads and the gap (compare.ts), plan values
    src/lib/                URL state, local preferences, toasts, chart axes
    src/pages/              One screen per file (subcategory/ is a folder), each its own lazily loaded chunk
    src/layout/AppLayout    Sidebar + page frame shared by all screens
    src/components/         App-only pieces shared by several pages
    src/mocks/              Sample data for sections without real data yet (labelled on screen)
    src/test/               Fake backend and renderApp() for tests
    e2e/                    Playwright smoke test (real Chrome, real API)
    scripts/check-bundle.mjs  Bundle size budgets, run by `pnpm build`
  packages/ui/              The design system, imported as `@metamenu/ui`
    src/styles/tokens.css   Every colour, font size, radius and shadow. Start here.
    src/primitives/         Buttons, pills, tooltips, tabs, switches, inputs…
    src/layout/             App shell, sidebar parts, category tree, cards, callouts
    src/data/               Tables, stat tiles, list rows, charts
    src/patterns/           Metamenu-specific pieces (bucket cards, match picker…)
  design-reference/         The original design boards (HTML). The visual source of truth.
```

## Scripts

Run from `design/`.

| Command                 | What it does                                                                                                                           |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`              | Run the app                                                                                                                            |
| `pnpm storybook`        | Run Storybook for `@metamenu/ui`                                                                                                       |
| `pnpm test`             | Unit and interaction tests (Vitest) for both packages, including axe accessibility checks of every screen                              |
| `pnpm typecheck`        | TypeScript for both packages                                                                                                           |
| `pnpm lint`             | ESLint. Also blocks hex colours in `apps/` (use tokens instead).                                                                       |
| `pnpm build`            | Production build of the library and the app. Fails if a bundle is over budget (entry 160 KB, any lazy chunk 30 KB, CSS 25 KB, gzipped) |
| `pnpm --filter web e2e` | Playwright smoke test of the main flow in your installed Chrome. Needs the API on :8000 with data; read-only                           |
| `pnpm format`           | Prettier, including Tailwind class sorting                                                                                             |
| `pnpm gen:api`          | Regenerate `apps/web/src/api/schema.d.ts` from the backend's Pydantic schemas (no server needed)                                       |

## Data and state

Where each kind of state lives, so screens only reload what changed:

- **Server data: TanStack Query.** Every read is a query option in `src/api/queries.ts`, with one cache key per resource (`keys.tree(projectId)`). Screens that need the same data share the entry, so it's fetched once. Loaded data (tree, overview, pages) stays fresh for 10 minutes; recommendations and plan items for 30 seconds and refresh when the tab regains focus. Components never call `fetch` or `http` directly.
- **Writes: mutations in `src/api/mutations.ts`.** Each one updates the screen at once (optimistic), rolls back with a toast on failure, and invalidates only the keys it changed. Example: adding to the plan refreshes `recommendations` and `planItems`, nothing else.
- **View state: the URL.** Filters, tabs and sorts use `useUrlState(key, default, enumParam([...]))` from `src/lib/urlState.ts`, so they survive a reload, work with Back and can be shared as links.
- **Per-viewer preferences: `useLocalPref`** (sidebar switches, expanded tree nodes). Safe when storage is blocked.
- **Everything else** (hover, open popovers, unsaved edits): `useState` in the component that owns it.

Route loaders in `src/app/router.tsx` start a screen's queries while its code downloads; they never block navigation or return data. Links go one step earlier: hovering or focusing a sidebar item, tree node or table row loads that screen's code and data (`usePrefetchScreen`), so most clicks open at once. Each section shows its own skeleton or error (`PageSkeleton`, `QueryError`), and moving between subcategories keeps the current one on screen until the next arrives.

Business rules live once in `src/domain/`: who leads a comparison and by how much (`compareRow`), site order and colours (`projectSites`). Never re-derive them in a screen.

API types come from the backend: change `app/schemas.py`, run `pnpm gen:api`, and fix what TypeScript flags. Never edit `schema.d.ts` or the aliases in `types.ts` by hand.

## Building a new screen

1. Add a page in `apps/web/src/pages/`, register its code and first data in `apps/web/src/app/screens.ts`, and add a route in `apps/web/src/app/router.tsx`. Build links with `useLinks()`, never by hand, and give them `usePrefetchProps()`.
2. Copy the closest existing page as a starting point. For example, `ActionPlanPage.tsx` is a header, summary tiles and a filtered table.
3. Compose it from `@metamenu/ui` components. Use token classes (`text-muted`, `bg-surface`, `rounded-2xl`) for any layout glue, never hex values.
4. If you need something the library doesn't have, add it to `packages/ui` rather than styling it inside the page. See [CONTRIBUTING.md](CONTRIBUTING.md).

A minimal page:

```tsx
import { Download } from 'lucide-react';
import { Button, Card, CardHeader, PageHeader, SourceFooter, StatTile, Well } from '@metamenu/ui';

export function ExamplePage() {
  return (
    <>
      <PageHeader
        title="Example"
        actions={
          <Button variant="primary">
            <Download size={16} aria-hidden />
            Export
          </Button>
        }
      />
      <Well columns={4}>
        <StatTile label="Actions" value={8} size="lg" />
      </Well>
      <Card>
        <CardHeader title="Details" count={12} />
        {/* Table, list rows, charts… */}
      </Card>
      <SourceFooter>Source: DataForSEO, Nov 2026</SourceFooter>
    </>
  );
}
```

## Docs

- [packages/ui/README.md](packages/ui/README.md): component reference and conventions
- [CONTRIBUTING.md](CONTRIBUTING.md): adding or changing components, testing
- Storybook (`pnpm storybook`): every component, its states, and a generated props table
- `/design-system` in the app: the whole system on one page
