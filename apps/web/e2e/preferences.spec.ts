import { expect, test } from './fixtures';

test.describe('preferences', () => {
  test('switches to Spanish and remembers it', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('button', { name: 'ES', exact: true }).click();

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Todos los productos');
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(page.getByTestId('price').first()).toHaveText(/US\$/);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Todos los productos');
  });

  test('switches to the dark theme and remembers it', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('button', { name: 'Switch to dark theme' }).click();

    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await expect(page.getByRole('button', { name: 'Switch to light theme' })).toBeVisible();
  });

  test.describe('with a dark system setting', () => {
    test.use({ colorScheme: 'dark' });

    test('follows the operating system until the user chooses', async ({ page }) => {
      await page.goto('/');

      await expect(page.locator('html')).toHaveClass(/dark/);
    });
  });
});
