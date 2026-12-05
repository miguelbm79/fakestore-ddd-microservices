import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test as base } from '@playwright/test';

/**
 * Fake Store's public demo accounts (https://fakestoreapi.com/docs), also served by the stub.
 * Each spec that changes a cart uses its own account, so parallel specs never collide.
 */
export const ACCOUNTS = {
  shopper: { username: 'mor_2314', password: '83r5^_' },
  auditor: { username: 'johnd', password: 'm38rmF$' },
} as const;

type Account = (typeof ACCOUNTS)[keyof typeof ACCOUNTS];

/**
 * Every test fails if the page throws or the browser blocks something under the
 * Content-Security-Policy: both would go unnoticed by assertions on visible text.
 */
export const test = base.extend<{ pageGuard: undefined }>({
  pageGuard: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on('pageerror', (error) => problems.push(`Uncaught error: ${error.message}`));
      page.on('console', (message) => {
        if (message.type() === 'error' && message.text().includes('Content Security Policy')) {
          problems.push(message.text());
        }
      });
      await use(undefined);
      expect(problems, 'uncaught errors or CSP violations').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export async function signIn(page: Page, account: Account): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Username').fill(account.username);
  await page.getByLabel('Password').fill(account.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
}

/** Leaves the signed-in user's cart empty, whatever earlier runs left in it. */
export async function emptyCart(page: Page): Promise<void> {
  await page.goto('/cart');
  const emptyButton = page.getByRole('button', { name: 'Empty cart' });
  const emptyState = page.getByRole('heading', { name: 'Your cart is empty' });
  await expect(emptyButton.or(emptyState)).toBeVisible();
  if (await emptyButton.isVisible()) {
    await emptyButton.click();
    await expect(emptyState).toBeVisible();
  }
}

/** Runs axe with the WCAG 2.2 A/AA rules and fails with a readable list of violations. */
export async function expectNoAccessibilityViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const violations = results.violations.map(
    (violation) =>
      `${violation.id} (${violation.impact ?? 'unknown'}): ${violation.help} -> ${violation.nodes
        .map((node) => node.target.join(' '))
        .join(', ')}`,
  );
  expect(violations).toEqual([]);
}
