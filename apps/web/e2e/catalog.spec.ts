import { expect, test } from './fixtures';

test.describe('catalog', () => {
  test('lists every product of the store', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('All products');
    await expect(page.getByTestId('product-count')).toHaveText('8 products');
    await expect(page.getByTestId('product-card')).toHaveCount(8);
  });

  test('keeps category and sort in the URL, so a reload or a shared link shows the same list', async ({
    page,
  }) => {
    await page.goto('/');

    await page.getByRole('button', { name: 'Electronics', exact: true }).click();
    await expect(page).toHaveURL(/category=electronics/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Electronics');
    await page.getByLabel('Sort by').selectOption('price-desc');
    await expect(page).toHaveURL(/sort=price-desc/);
    await expect(page.getByTestId('price')).toHaveText(['$109.00', '$64.00']);

    await page.reload();

    await expect(page.getByRole('button', { name: 'Electronics', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByTestId('price')).toHaveText(['$109.00', '$64.00']);
  });

  test('filters by maximum price and clears every filter at once', async ({ page }) => {
    await page.goto('/?sort=price-asc');

    await page.getByLabel('Max price').fill('30');

    await expect(page).toHaveURL(/maxPrice=30/);
    await expect(page.getByTestId('price')).toHaveText(['$9.85', '$22.30']);
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId('product-card')).toHaveCount(8);
  });

  test('opens a product and goes back to the shop', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('link', { name: /WD 2TB Elements/ }).click();

    await expect(page).toHaveURL(/\/products\/9$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('WD 2TB Elements');
    await expect(page).toHaveTitle(/WD 2TB Elements.* \| Fake Store/);
    await page.getByRole('link', { name: 'Back to shop' }).click();
    await expect(page.getByTestId('product-card')).toHaveCount(8);
  });

  test('shows a not-found page for unknown products', async ({ page }) => {
    await page.goto('/products/999');

    await expect(page.getByRole('heading', { name: "This product doesn't exist" })).toBeVisible();
  });
});
