import { describe, expect, it } from 'vitest';

import { cart, cartItem, CATEGORIES, loginResult, problem, PRODUCTS } from '../helpers/fixtures';
import { renderApp, settle, signIn, waitForRoute } from '../helpers/render';
import { apiUrl, http, HttpResponse, PROBLEM_HEADERS, server } from '../helpers/server';

const notFound = (): Response =>
  HttpResponse.json(problem(404, 'NOT_FOUND'), { status: 404, headers: PROBLEM_HEADERS });

function mockCatalog(): void {
  server.use(
    http.get(apiUrl('/api/categories'), () =>
      HttpResponse.json({ data: CATEGORIES, meta: { count: 4 } }),
    ),
    http.get(apiUrl('/api/products'), () =>
      HttpResponse.json({ data: PRODUCTS, meta: { count: 3 } }),
    ),
    http.get(apiUrl('/api/categories/:category/products'), ({ params }) => {
      const items = PRODUCTS.filter((p) => p.category === params.category);
      return HttpResponse.json({ data: items, meta: { count: items.length } });
    }),
  );
}

function mockCart(items = [cartItem(1, 2, 10_995)]): void {
  server.use(http.get(apiUrl('/api/cart'), () => HttpResponse.json({ data: cart(items) })));
}

const texts = (
  wrapper: { findAll: (s: string) => { text: () => string }[] },
  selector: string,
): string[] => wrapper.findAll(selector).map((node) => node.text());

describe('catalog page', () => {
  it('lists products with their price tags', async () => {
    mockCatalog();

    const { wrapper } = await renderApp('/');

    expect(wrapper.find('h1').text()).toBe('All products');
    expect(wrapper.find('[data-testid=product-count]').text()).toBe('3 products');
    expect(texts(wrapper, '[data-testid=price]')).toEqual(['$109.95', '$695.00', '$64.00']);
  });

  it('applies category, sort and price filters from the URL', async () => {
    mockCatalog();

    const { wrapper, router } = await renderApp('/?sort=price-asc&maxPrice=200');

    expect(texts(wrapper, '[data-testid=price]')).toEqual(['$64.00', '$109.95']);
    await wrapper
      .findAll('button[aria-pressed]')
      .find((b) => b.text() === 'Jewelry')
      ?.trigger('click');
    await settle();
    expect(router.currentRoute.value.query).toMatchObject({ category: 'jewelery' });
    expect(wrapper.find('h1').text()).toBe('Jewelry');
  });

  it('updates the URL when the sort changes and clears all filters', async () => {
    mockCatalog();
    const { wrapper, router } = await renderApp('/?category=electronics');

    await wrapper.find('[data-testid=sort]').setValue('price-desc');
    await settle();
    expect(router.currentRoute.value.query).toEqual({
      category: 'electronics',
      sort: 'price-desc',
    });

    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Clear filters')
      ?.trigger('click');
    await settle();
    expect(router.currentRoute.value.query).toEqual({});
  });

  it('commits the price slider when released', async () => {
    mockCatalog();
    const { wrapper, router } = await renderApp('/');
    const slider = wrapper.find('[data-testid=max-price]');

    await slider.setValue('100');
    expect(wrapper.find('[data-testid=max-price-value]').text()).toBe('Up to $100.00');
    await slider.trigger('change');
    await settle();

    expect(router.currentRoute.value.query).toEqual({ maxPrice: '100' });
    expect(wrapper.find('[data-testid=product-count]').text()).toBe('1 product');
  });

  it('explains when no product matches', async () => {
    mockCatalog();

    const { wrapper } = await renderApp('/?maxPrice=10');

    expect(wrapper.text()).toContain('No products match these filters');
  });

  it('offers a retry when the catalog is down', async () => {
    server.use(
      http.get(apiUrl('/api/categories'), () =>
        HttpResponse.json({ data: [], meta: { count: 0 } }),
      ),
      http.get(apiUrl('/api/products'), () =>
        HttpResponse.json(problem(503, 'UPSTREAM_UNAVAILABLE'), {
          status: 503,
          headers: PROBLEM_HEADERS,
        }),
      ),
    );
    const { wrapper } = await renderApp('/');
    expect(wrapper.find('[role=alert]').text()).toContain('The catalog is unavailable right now');

    mockCatalog();
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Try again')
      ?.trigger('click');
    await settle();

    expect(wrapper.findAll('[data-testid=product-card]')).toHaveLength(3);
  });
});

describe('product page', () => {
  const productUrl = apiUrl('/api/products/:id');

  it('asks signed-out visitors to sign in to buy', async () => {
    server.use(http.get(productUrl, () => HttpResponse.json({ data: PRODUCTS[0] })));

    const { wrapper } = await renderApp('/products/1');

    expect(wrapper.find('h1').text()).toBe('Backpack');
    expect(document.title).toBe('Backpack | Fake Store');
    const signInLink = wrapper.findAll('a').find((a) => a.text() === 'Sign in to buy');
    expect(signInLink?.attributes('href')).toBe('/login?redirect=/products/1');
  });

  it('adds the chosen quantity to the cart', async () => {
    signIn();
    mockCart([]);
    let body: unknown;
    server.use(
      http.get(productUrl, () => HttpResponse.json({ data: PRODUCTS[0] })),
      http.post(apiUrl('/api/cart/items'), async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ data: cart([cartItem(1, 3, 10_995)]) });
      }),
    );
    const { wrapper } = await renderApp('/products/1');

    await wrapper.find('button[aria-label="Add one more Backpack"]').trigger('click');
    await wrapper.find('button[aria-label="Add one more Backpack"]').trigger('click');
    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('Add to cart'))
      ?.trigger('click');
    await settle();

    expect(body).toEqual({ productId: 1, quantity: 3 });
    expect(wrapper.find('[data-testid=cart-count]').text()).toBe('3');
    expect(wrapper.find('[data-testid=toast]').text()).toContain('Added to your cart');
  });

  it('explains the per-product limit when the cart rejects the quantity (422)', async () => {
    signIn();
    mockCart([]);
    server.use(
      http.get(productUrl, () => HttpResponse.json({ data: PRODUCTS[0] })),
      http.post(apiUrl('/api/cart/items'), () =>
        HttpResponse.json(problem(422, 'DOMAIN_RULE_VIOLATION'), {
          status: 422,
          headers: PROBLEM_HEADERS,
        }),
      ),
    );
    const { wrapper } = await renderApp('/products/1');

    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('Add to cart'))
      ?.trigger('click');
    await settle();

    expect(wrapper.find('[role=alert]').text()).toBe('Up to 10 units per product.');
  });

  it('shows a toast for other failures', async () => {
    signIn();
    mockCart([]);
    server.use(
      http.get(productUrl, () => HttpResponse.json({ data: PRODUCTS[0] })),
      http.post(apiUrl('/api/cart/items'), () => HttpResponse.error()),
    );
    const { wrapper } = await renderApp('/products/1');

    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('Add to cart'))
      ?.trigger('click');
    await settle();

    expect(wrapper.find('[data-testid=toast]').text()).toContain("That didn't work");
  });

  it('says when the product does not exist', async () => {
    server.use(http.get(productUrl, () => notFound()));

    const { wrapper } = await renderApp('/products/999');

    expect(wrapper.text()).toContain("This product doesn't exist");
  });

  it('offers a retry when the product cannot be loaded', async () => {
    server.use(http.get(productUrl, () => HttpResponse.error()));

    const { wrapper } = await renderApp('/products/1');

    expect(wrapper.find('[role=alert]').text()).toContain('The catalog is unavailable right now');
  });
});

describe('login page', () => {
  const login = apiUrl('/api/auth/login');

  async function submit(wrapper: Awaited<ReturnType<typeof renderApp>>['wrapper']): Promise<void> {
    await wrapper.find('form').trigger('submit');
    await settle();
  }

  it('signs in with the demo account and goes back where the user was', async () => {
    mockCart([]);
    server.use(http.post(login, () => HttpResponse.json({ data: loginResult() })));
    const { wrapper, router } = await renderApp('/login?redirect=/cart');
    expect(wrapper.text()).toContain('Sign in to see your cart and orders.');

    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Fill in the demo account')
      ?.trigger('click');
    await submit(wrapper);
    await waitForRoute(router, '/cart');

    expect(wrapper.text()).toContain('Hi, David');
  });

  it('asks for both fields before calling the API', async () => {
    const { wrapper } = await renderApp('/login');

    await submit(wrapper);

    expect(wrapper.find('#login-error').text()).toBe('Enter your username and password.');
  });

  it.each<{ status: number; headers: Record<string, string>; message: string }>([
    { status: 401, headers: {}, message: 'Wrong username or password.' },
    {
      status: 429,
      headers: { 'retry-after': '600' },
      message: 'Too many failed attempts. Try again in 10 minutes.',
    },
    {
      status: 502,
      headers: {},
      message: 'Sign-in is unavailable right now. Try again in a moment.',
    },
  ])('explains a $status answer', async ({ status, headers, message }) => {
    server.use(
      http.post(login, () =>
        HttpResponse.json(problem(status, 'ERROR'), {
          status,
          headers: { ...PROBLEM_HEADERS, ...headers },
        }),
      ),
    );
    const { wrapper } = await renderApp('/login');

    await wrapper.find('input[name=username]').setValue('mor_2314');
    await wrapper.find('input[name=password]').setValue('wrong');
    await submit(wrapper);

    expect(wrapper.find('#login-error').text()).toBe(message);
    expect(wrapper.find('input[name=password]').attributes('aria-invalid')).toBe('true');
  });
});

describe('cart page', () => {
  it('shows the lines and the total, and changes quantities', async () => {
    signIn();
    mockCart([cartItem(1, 2, 10_995), cartItem(9, 1, 6_400)]);
    server.use(
      http.patch(apiUrl('/api/cart/items/9'), () =>
        HttpResponse.json({ data: cart([cartItem(1, 2, 10_995), cartItem(9, 2, 6_400)]) }),
      ),
      http.delete(apiUrl('/api/cart/items/1'), () =>
        HttpResponse.json({ data: cart([cartItem(9, 2, 6_400)]) }),
      ),
    );
    const { wrapper } = await renderApp('/cart');
    expect(wrapper.findAll('[data-testid=cart-line]')).toHaveLength(2);
    expect(wrapper.find('[data-testid=cart-total]').text()).toBe('$283.90');

    await wrapper.find('button[aria-label="Add one more Product 9"]').trigger('click');
    await settle();
    expect(wrapper.find('[data-testid=cart-total]').text()).toBe('$347.90');

    await wrapper.find('button[aria-label="Remove Product 1 from the cart"]').trigger('click');
    await settle();
    expect(wrapper.findAll('[data-testid=cart-line]')).toHaveLength(1);
  });

  it('checks out and opens the order history', async () => {
    signIn();
    mockCart();
    const order = cart([cartItem(1, 2, 10_995)], {
      status: 'CHECKED_OUT',
      checkedOutAt: '2026-12-05T16:00:00.000Z',
    });
    server.use(
      http.post(apiUrl('/api/cart/checkout'), () => HttpResponse.json({ data: order })),
      http.get(apiUrl('/api/cart/orders'), () =>
        HttpResponse.json({ data: [order], meta: { count: 1 } }),
      ),
    );
    const { wrapper, router } = await renderApp('/cart');

    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Check out')
      ?.trigger('click');
    await waitForRoute(router, '/orders');

    expect(router.currentRoute.value.query.placed).toBe(order.id);
    expect(wrapper.text()).toContain("Order placed. It's at the top of your history.");
    expect(wrapper.find('[data-testid=cart-count]').exists()).toBe(false);
  });

  it('reloads and explains when the cart changed in another tab (409)', async () => {
    signIn();
    mockCart();
    server.use(
      http.delete(apiUrl('/api/cart/items'), () =>
        HttpResponse.json(problem(409, 'CONFLICT'), { status: 409, headers: PROBLEM_HEADERS }),
      ),
    );
    const { wrapper } = await renderApp('/cart');

    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Empty cart')
      ?.trigger('click');
    await settle();

    expect(wrapper.find('[data-testid=toast]').text()).toContain(
      'Your cart changed in another tab',
    );
  });

  it('invites to browse when the cart is empty', async () => {
    signIn();
    server.use(http.get(apiUrl('/api/cart'), () => notFound()));

    const { wrapper } = await renderApp('/cart');

    expect(wrapper.text()).toContain('Your cart is empty');
  });

  it('offers a retry when the cart cannot be loaded', async () => {
    signIn();
    server.use(http.get(apiUrl('/api/cart'), () => HttpResponse.error()));

    const { wrapper } = await renderApp('/cart');

    expect(wrapper.find('[role=alert]').text()).toContain('Your cart is unavailable right now');
  });
});

describe('orders page', () => {
  it('lists past orders, newest first', async () => {
    signIn();
    mockCart([]);
    const orders = [
      cart([cartItem(1, 1)], {
        id: 'aaaaaaaa-0000',
        status: 'CHECKED_OUT',
        checkedOutAt: '2026-12-05T16:00:00.000Z',
      }),
      cart([cartItem(2, 3)], {
        id: 'bbbbbbbb-0000',
        status: 'CHECKED_OUT',
        checkedOutAt: '2026-12-04T10:00:00.000Z',
      }),
    ];
    server.use(
      http.get(apiUrl('/api/cart/orders'), () =>
        HttpResponse.json({ data: orders, meta: { count: 2 } }),
      ),
    );

    const { wrapper } = await renderApp('/orders');

    expect(texts(wrapper, '[data-testid=order] h2')).toEqual(['Order aaaaaaaa', 'Order bbbbbbbb']);
  });

  it('explains when there are no orders yet', async () => {
    signIn();
    mockCart([]);
    server.use(
      http.get(apiUrl('/api/cart/orders'), () =>
        HttpResponse.json({ data: [], meta: { count: 0 } }),
      ),
    );

    const { wrapper } = await renderApp('/orders');

    expect(wrapper.text()).toContain('No orders yet');
  });

  it('offers a retry when orders cannot be loaded', async () => {
    signIn();
    mockCart([]);
    server.use(http.get(apiUrl('/api/cart/orders'), () => HttpResponse.error()));

    const { wrapper } = await renderApp('/orders');

    expect(wrapper.find('[role=alert]').text()).toContain('Your orders are unavailable right now');
  });
});

describe('app shell', () => {
  it('switches language and theme from the header', async () => {
    mockCatalog();
    const { wrapper } = await renderApp('/');

    await wrapper
      .findAll('button[lang]')
      .find((b) => b.text() === 'ES')
      ?.trigger('click');
    await wrapper.find('[data-testid=theme-toggle]').trigger('click');
    await settle();

    expect(wrapper.find('h1').text()).toBe('Todos los productos');
    expect(document.title).toBe('Todos los productos | Fake Store');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(wrapper.find('[data-testid=theme-toggle]').attributes('aria-label')).toBe(
      'Cambiar a tema claro',
    );
  });

  it('signs out and forgets the cart', async () => {
    signIn();
    mockCatalog();
    mockCart();
    const { wrapper } = await renderApp('/');
    expect(wrapper.find('[data-testid=cart-count]').text()).toBe('2');

    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Sign out')
      ?.trigger('click');
    await settle();

    expect(wrapper.find('[data-testid=cart-count]').exists()).toBe(false);
    expect(wrapper.find('[data-testid=toast]').text()).toContain('Signed out');
    await wrapper.find('[data-testid=toast] button').trigger('click');
    expect(wrapper.find('[data-testid=toast]').exists()).toBe(false);
  });

  it('shows a not-found page for unknown addresses', async () => {
    const { wrapper } = await renderApp('/nothing/here');

    expect(wrapper.find('h1').text()).toBe('Page not found');
    expect(document.title).toBe('Page not found | Fake Store');
  });
});
