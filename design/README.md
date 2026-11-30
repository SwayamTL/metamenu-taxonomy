# Metamenu frontend (design system)

Frontend for the Metamenu taxonomy app: a React design system (`@metamenu/ui`) and the app built from it (`apps/web`). It lives in `design/`, next to the backend at the repo root.

All six screens from the design (Overview, Competitors, Category, Subcategory, Action plan, Page audit) are built and run on mock data. They aren't connected to the backend API yet.

## Quick start

Needs Node 22+ and pnpm 11. Everything runs from this `design/` folder.

```bash
cd design
pnpm install
pnpm dev          # app on http://localhost:5173
pnpm storybook    # component docs on http://localhost:6006
```

Open **http://localhost:5173/design-system** to see every component on one page.

## Layout

```
design/
  apps/web/                 The app (Vite + React Router)
    src/pages/              One file per screen
    src/layout/AppLayout    Sidebar + page frame shared by all screens
    src/components/         App-only pieces shared by several pages
    src/mocks/              Mock data, copied from the design boards. Replace with API calls.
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

| Command | What it does |
|---|---|
| `pnpm dev` | Run the app |
| `pnpm storybook` | Run Storybook for `@metamenu/ui` |
| `pnpm test` | Unit and interaction tests (Vitest) for both packages |
| `pnpm typecheck` | TypeScript for both packages |
| `pnpm lint` | ESLint. Also blocks hex colours in `apps/` (use tokens instead). |
| `pnpm build` | Production build of the library and the app |
| `pnpm format` | Prettier, including Tailwind class sorting |

## Building a new screen

1. Add a page in `apps/web/src/pages/` and a route in `apps/web/src/App.tsx`.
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
