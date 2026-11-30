# Contributing

## Adding or changing a component

When a screen needs something the library doesn't have, build it in `packages/ui`, not inside the page. Then:

1. **Component:** put it in the right folder.
   - `primitives/`: generic controls.
   - `layout/`: page structure.
   - `data/`: tables, metrics, charts.
   - `patterns/`: anything that knows Metamenu concepts (rankings, plans, matches).

   Use tokens only (no hex values), accept `className`, and add short JSDoc comments on props. They appear in Storybook's props table.
2. **Export:** add it to `packages/ui/src/index.ts`.
3. **Story:** add or extend a `*.stories.tsx` next to it, showing every variant and state. Stories that use `useState` need `render: function Render() { … }` (lint enforces this).
4. **Test:** add behaviour tests in the folder's `*.test.tsx`: clicks, keyboard, `aria-*` state. Use Testing Library queries by role and name, the way a user would find things.
5. **Design-system page:** add a specimen to `apps/web/src/pages/DesignSystemPage.tsx`, so the one-page overview stays complete.

If you only change how a component looks, update its token in `tokens.css` when the change should apply everywhere.

## Checking your work

Before opening a pull request:

```bash
pnpm typecheck && pnpm lint && pnpm test
```

Then look at it in a browser. Tests don't catch visual problems.

- `pnpm dev`, then open the screens you touched and `/design-system`
- `pnpm storybook`, open your component's stories, and check the **Accessibility** panel for violations
- Compare against the matching board in `design-reference/` when matching the design
- Try it with the keyboard only: Tab, arrows, Enter, Escape

## Code style

- TypeScript strict mode. No `any`.
- Prettier formats code and sorts Tailwind classes (`pnpm format`).
- Components are function components. Use `forwardRef` when callers may need the DOM node, e.g. buttons and inputs.
- Variants use `class-variance-authority` (`cva`). See `Button.tsx` for the pattern.
- Mock data lives in `apps/web/src/mocks/`, never inside components.
