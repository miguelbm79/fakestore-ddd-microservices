import {
  ACCOUNTS,
  emptyCart,
  expect,
  expectNoAccessibilityViolations,
  signIn,
  test,
} from './fixtures';

// Automated checks catch roughly a third of accessibility problems (contrast, names, roles,
// landmarks...). Keyboard use and screen reader output still need a person.
for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`accessibility, ${colorScheme} theme`, () => {
    test.use({ colorScheme });

    test('catalog', async ({ page }) => {
      await page.goto('/');
      await expect(page.getByTestId('product-card')).toHaveCount(8);

      await expectNoAccessibilityViolations(page);
    });

    test('product', async ({ page }) => {
      await page.goto('/products/1');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

      await expectNoAccessibilityViolations(page);
    });

    test('sign in, with an error message', async ({ page }) => {
      await page.goto('/login');
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
      await expect(page.getByRole('alert')).toHaveText('Enter your username and password.');

      await expectNoAccessibilityViolations(page);
    });

    test('page not found', async ({ page }) => {
      await page.goto('/nothing-here');
      await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();

      await expectNoAccessibilityViolations(page);
    });
  });
}

test('accessibility of the cart and the order history', async ({ page }) => {
  await signIn(page, ACCOUNTS.auditor);
  await emptyCart(page);
  await page.goto('/products/9');
  await page.getByRole('button', { name: 'Add to cart' }).click();
  await expect(page.getByTestId('cart-count')).toHaveText('1');

  await page.goto('/cart');
  await expect(page.getByTestId('cart-line')).toHaveCount(1);
  await expectNoAccessibilityViolations(page);

  await page.goto('/orders');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your orders');
  await expectNoAccessibilityViolations(page);

  await emptyCart(page);
});

test('accessibility on a phone-sized screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByTestId('product-card')).toHaveCount(8);

  await expectNoAccessibilityViolations(page);
});
