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

  // Categories: sort by traffic gap from the header.
  await nav.getByRole('link', { name: 'Categories' }).click();
  const table = page.getByRole('region', { name: 'Subcategories' });
  await expect(table.getByRole('row').nth(1)).toBeVisible();
  await table.getByRole('button', { name: /Traffic gap/ }).click();
  await expect(page).toHaveURL(/sort=gap-desc/);
  // Read the first row only once the table has re-sorted.
  await expect(table.getByRole('columnheader', { name: /Traffic gap/ })).toHaveAttribute(
    'aria-sort',
    'descending',
  );

  // The row with the biggest gap opens its Subcategory page.
  const first = table.getByRole('row').nth(1).getByRole('link').first();
  const name = (await first.textContent())!.trim();
  await first.click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  const card = page.getByRole('region', { name: 'Page-level performance and opportunities' });
  await expect(card.getByRole('tablist', { name: 'Page groups' })).toBeVisible();
  await page.getByRole('tab', { name: 'Page audit and schema' }).click();
  await expect(page).toHaveURL(/tab=audit/);

  // One Back returns to Categories with its sort: tabs and filters replace the history entry
  // instead of adding one, so Back leaves a screen rather than undoing each click.
  await page.goBack();
  await expect(page).toHaveURL(/categories.*sort=gap-desc/);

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
