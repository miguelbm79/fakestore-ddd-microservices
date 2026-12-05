import { ACCOUNTS, emptyCart, expect, signIn, test } from './fixtures';

// Same account in both tests: run them one after the other.
test.describe.configure({ mode: 'serial' });

test.describe('shopping', () => {
  test('asks to sign in before showing the cart, then goes back to it', async ({ page }) => {
    await page.goto('/cart');

    await expect(page).toHaveURL(/\/login\?redirect=/);
    await expect(page.getByText('Sign in to see your cart and orders.')).toBeVisible();
    await page.getByRole('button', { name: 'Fill in the demo account' }).click();
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();

    await expect(page).toHaveURL(/\/cart$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your cart');
  });

  test('adds a product, checks out and finds the order in the history', async ({ page }) => {
    await signIn(page, ACCOUNTS.shopper);
    await emptyCart(page);

    await page.goto('/products/1');
    await page.getByRole('button', { name: /^Add one more/ }).click();
    await page.getByRole('button', { name: 'Add to cart' }).click();
    await expect(page.getByTestId('toast')).toContainText('Added to your cart');
    await expect(page.getByTestId('cart-count')).toHaveText('2');

    await page.getByTestId('cart-link').click();
    await expect(page.getByTestId('cart-line')).toHaveCount(1);
    await expect(page.getByTestId('cart-total')).toHaveText('$219.90');
    await page.getByRole('button', { name: 'Check out' }).click();

    await expect(page).toHaveURL(/\/orders\?placed=/);
    await expect(page.getByText("Order placed. It's at the top of your history.")).toBeVisible();
    await expect(page.getByTestId('order').first()).toContainText('$219.90');
    await expect(page.getByTestId('cart-count')).toBeHidden();
  });
});
