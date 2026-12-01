import { defineConfig } from '@playwright/test';

/**
 * End-to-end smoke test: the production build in a real Chrome, against the real API.
 * Needs the backend on localhost:8000 with data loaded (uv run uvicorn app.main:app).
 * Run: pnpm --filter web e2e
 */
export default defineConfig({
  testDir: './e2e',
  // *.e2e.ts, so Vitest (which runs *.test.* and *.spec.*) leaves these alone.
  testMatch: '*.e2e.ts',
  timeout: 30_000,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4174',
    // The installed Google Chrome: no browser download needed.
    channel: 'chrome',
    headless: true,
    viewport: { width: 1440, height: 1000 },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'pnpm build && pnpm exec vite preview --port 4174 --strictPort',
    url: 'http://localhost:4174',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
