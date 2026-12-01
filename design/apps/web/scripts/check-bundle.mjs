// Fails the build when a bundle grows past its budget (gzipped bytes, what users download).
// Run after `vite build`: node scripts/check-bundle.mjs
// Raising a budget is fine when the growth is worth it: change the number here, in the same change.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const dist = new URL('../dist/', import.meta.url).pathname;
const KB = 1024;
const budgets = {
  /** First load: React, the router, the query cache, the design system's shared parts, the app frame. */
  entry: 160 * KB,
  /** Any one lazily loaded chunk (a screen, or code shared by a few screens). */
  chunk: 30 * KB,
  /** All CSS. */
  css: 25 * KB,
};

const html = readFileSync(join(dist, 'index.html'), 'utf8');
const entryName = /assets\/(index-[\w-]+\.js)/.exec(html)?.[1];
const assets = readdirSync(join(dist, 'assets'));

const rows = assets
  .filter((f) => f.endsWith('.js') || f.endsWith('.css'))
  .map((file) => {
    const size = gzipSync(readFileSync(join(dist, 'assets', file))).length;
    const kind = file.endsWith('.css') ? 'css' : file === entryName ? 'entry' : 'chunk';
    return { file, kind, size, budget: budgets[kind] };
  })
  .sort((a, b) => b.size - a.size);

const cssTotal = rows.filter((r) => r.kind === 'css').reduce((sum, r) => sum + r.size, 0);
const over = rows.filter((r) => r.kind !== 'css' && r.size > r.budget);
if (cssTotal > budgets.css) over.push({ file: 'all CSS', size: cssTotal, budget: budgets.css });

const fmt = (n) => `${(n / KB).toFixed(1)} KB`;
console.log('Bundle sizes (gzipped):');
for (const r of rows.slice(0, 10)) {
  console.log(`  ${fmt(r.size).padStart(9)}  ${r.kind.padEnd(5)}  ${r.file}`);
}
console.log(`  ${fmt(cssTotal).padStart(9)}  css    (total)`);

if (!entryName) {
  console.error('Could not find the entry chunk in dist/index.html.');
  process.exit(1);
}
if (over.length) {
  console.error('\nOver budget:');
  for (const r of over) console.error(`  ${r.file}: ${fmt(r.size)} (budget ${fmt(r.budget)})`);
  process.exit(1);
}
console.log('All within budget.');
