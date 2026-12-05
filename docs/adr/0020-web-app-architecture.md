# 20. Web app architecture

- Status: Accepted
- Date: 2026-12-05

## Context

Phase 6 adds the storefront: browse and filter the catalog, sign in, manage the cart, check out and see past orders. It is the only part of the system a non-developer sees, so it also has to show care for accessibility, languages and performance. It consumes only the public API of the gateway (ADR 0014), described by the OpenAPI contract (ADR 0017).

## Decision

**Stack.** Vue 3 with `<script setup>` and TypeScript, Vue Router, Pinia, vue-i18n and Tailwind CSS 4, built with Vite. It lives in the monorepo as the `apps/web` workspace, so it shares the lint, format and CI setup.

**Structure by feature, not by file type.** `src/features/{catalog,auth,cart,orders,shell}` hold each screen with its parts; `components/` holds only generic UI (price tag, quantity stepper, status panel); `stores/` holds state shared across screens (session, cart, notifications); `api/` is the only place that talks HTTP.

**Typed API client generated from the contract.** `npm run api:types` turns the gateway's `openapi.yaml` into TypeScript types (`openapi-typescript`), and `openapi-fetch` uses them: a wrong path, parameter or body is a compile error, and a contract change shows up as type errors in the web app. Errors become an `ApiError` built from the Problem Details body (ADR 0006), so screens can react to `status` and `code` (401, 409, 422, 429 with `Retry-After`) instead of parsing messages.

**The server owns the data.** The cart store sends every change to the cart service and renders the cart it answers with; it never recalculates totals (ADR 0009, 0010). A `409 Conflict` (optimistic locking, ADR 0011) reloads the cart and tells the user.

**The URL is the state of the catalog.** Category, sort and maximum price live in the query string (`/?category=electronics&sort=price-asc`), parsed and validated in one pure module (`catalog-filters.ts`). A reload, the back button or a shared link shows the same list; invalid values fall back to defaults instead of failing.

**Languages.** English and Spanish with vue-i18n. Messages are compiled at build time (`@intlify/unplugin-vue-i18n`), so the runtime needs no message compiler and no `eval` (see the Content-Security-Policy in ADR 0022). Money and dates use `Intl` with the locale (`$109.95` / `US$ 109,95`). The choice is saved and sets `<html lang>`.

**Theme.** Light and dark themes through CSS variables, following the operating system until the user chooses. A small external script applies the saved theme before the first paint, which avoids a flash of the wrong theme without an inline script.

**Accessibility as a requirement.** Semantic HTML first (landmarks, one `h1` per page, real buttons and links), visible focus, a skip link, live regions for notifications, `prefers-reduced-motion`, page titles that change with the page and the language. Automated checks run on every pull request (below).

**Tests.**

- Unit and component tests with Vitest, Vue Test Utils and Mock Service Worker: the whole app is mounted on a route with the API mocked at the network level, and tests act like a user (click, type) instead of calling component internals. Any request without a mock fails the test. Coverage: 80 % minimum.
- End-to-end tests with Playwright against the real system in Docker Compose (nginx, gateway, services, PostgreSQL, Fake Store stub). They also fail on any uncaught error or Content-Security-Policy violation, and run axe-core (WCAG 2.2 A and AA rules) on every screen, in both themes and on a phone-sized screen.

## Consequences

- The contract, not hand-written interfaces, is the source of truth in the browser too. The cost: regenerate the types when `openapi.yaml` changes (the generated file is committed and reviewed).
- No server-side rendering. Search engines are not a goal for a demo store, and a static build is cheaper to host (ADR 0022). Product pages would need SSR or prerendering if SEO mattered.
- Automated accessibility checks catch only part of the problems (contrast, names, roles, structure); keyboard use and screen reader behavior still need manual testing.
