// The main flow on real data: Overview → Categories → a subcategory → Competitors → Action plan.
// Read-only: it clicks filters, tabs and sorts, never "Add to plan", so the database is untouched.
import { expect, test, type Page } from '@playwright/test';

/** Fail the test on any console error or failed API request. */
function watchForErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`page: ${e.message}`));
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);
  });
  return errors;
}

test('the main flow works end to end', async ({ page }) => {
  const errors = watchForErrors(page);
  const nav = page.getByRole('complementary', { name: 'App navigation' });

  // "/" opens the first project's Overview.
  await page.goto('/');
  await expect(page).toHaveURL(/\/projects\/\d+$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();

  // A KPI tile picks the chart and lands in the URL.
  const metrics = page.getByRole('region', { name: 'Site metrics' });
  await metrics.getByRole('button', { name: /^Organic keywords/ }).click();
  await expect(page).toHaveURL(/metric=organic_keywords/);
  await expect(
    page.getByRole('region', { name: 'Trend' }).getByRole('heading', { name: 'Organic keywords' }),
  ).toBeVisible();

  // All categories: biggest gap first; the header flips the sort and lands in the URL.
  await nav.getByRole('link', { name: 'Categories' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Categories' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Where to focus' })).toBeVisible();
  const table = page.getByRole('region', { name: 'Categories', exact: true });
  const gapHeader = table.getByRole('columnheader', { name: /Traffic gap/ });
  await expect(table.getByRole('row').nth(1)).toBeVisible();
  await table.getByRole('button', { name: /Traffic gap/ }).click();
  await expect(page).toHaveURL(/sort=gap-asc/);
  await expect(gapHeader).toHaveAttribute('aria-sort', 'ascending');
  await table.getByRole('button', { name: /Traffic gap/ }).click();
  // Read the first row only once the table has re-sorted.
  await expect(gapHeader).toHaveAttribute('aria-sort', 'descending');

  // The row with the biggest gap opens its page: a category with product types under it opens its
  // Category page (then its first subcategory), a leaf opens its Subcategory page directly.
  const first = table.getByRole('row').nth(1).getByRole('link').first();
  const name = (await first.textContent())!.trim();
  await first.click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  let screensVisited = 1;
  if (/\/categories\/\d+/.test(page.url())) {
    const subcategories = page.getByRole('region', { name: 'Subcategories', exact: true });
    const child = subcategories.getByRole('row').nth(1).getByRole('link').first();
    const childName = (await child.textContent())!.trim();
    await child.click();
    await expect(page.getByRole('heading', { level: 1, name: childName })).toBeVisible();
    screensVisited = 2;
  }
  await expect(page).toHaveURL(/\/subcategories\/\d+/);
  const card = page.getByRole('region', { name: 'Page-level performance and opportunities' });
  await expect(card.getByRole('region', { name: 'Page groups' })).toBeVisible();
  await page.getByRole('tab', { name: 'Page audit and schema' }).click();
  await expect(page).toHaveURL(/tab=audit/);

  // Back returns to Categories with its sort, one Back per screen: tabs and filters replace the
  // history entry instead of adding one, so Back leaves a screen rather than undoing each click.
  for (let i = 0; i < screensVisited; i++) await page.goBack();
  await expect(page).toHaveURL(/\/categories(\?|$)/);
  await expect(gapHeader).toHaveAttribute('aria-sort', 'descending');

  // Competitors: whole-site traffic for the client and every competitor.
  await nav.getByRole('link', { name: 'Competitors' }).click();
  const traffic = page.getByRole('region', { name: 'Organic traffic' });
  await expect(traffic.getByRole('row')).toHaveCount(4);

  // Action plan loads (empty or not).
  await nav.getByRole('link', { name: /^Action plan/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Action plan' })).toBeVisible();

  expect(errors).toEqual([]);
});

test('an unknown project and an unknown subcategory explain themselves', async ({ page }) => {
  await page.goto('/projects/999999');
  await expect(page.getByRole('heading', { level: 1, name: 'Project not found' })).toBeVisible();
  await page.goto('/projects/1/subcategories/999999');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Subcategory not found' }),
  ).toBeVisible();
});
