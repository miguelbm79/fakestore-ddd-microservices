# 21. Access token storage in the browser

- Status: Accepted
- Date: 2026-12-05

## Context

The identity service issues a short-lived JWT access token (15 minutes, RS256, ADR 0013) and the gateway expects it in the `Authorization: Bearer` header (ADR 0014). The web app has to keep it somewhere between requests. The options:

| Where                                    | Survives reload | Readable by injected script (XSS) | Sent automatically (CSRF risk)            |
| ---------------------------------------- | --------------- | --------------------------------- | ----------------------------------------- |
| Memory (a JavaScript variable)           | No              | Yes, while the page is open       | No                                        |
| `sessionStorage`                         | Yes, per tab    | Yes                               | No                                        |
| `localStorage`                           | Yes, forever    | Yes                               | No                                        |
| `HttpOnly` cookie set by a backend (BFF) | Yes             | No                                | Yes, needs `SameSite` and CSRF protection |

The most robust option is a backend for frontend (BFF): a server keeps the token and the browser only holds an `HttpOnly`, `Secure`, `SameSite` session cookie. It adds a stateful component and moves the gateway's token handling into it.

## Decision

Keep the session (token, expiry time and public profile) in **`sessionStorage`**, and reduce what an attacker could do with it:

- **Short lifetime, no refresh token.** The token expires after 15 minutes; a timer signs the user out at that moment, and any `401` from the gateway does the same. There is no long-lived refresh token in the browser.
- **Scope.** `sessionStorage` is per tab and is deleted when the tab closes, unlike `localStorage`.
- **XSS defenses come first.** Vue escapes all interpolated text, the app never uses `v-html`, and a strict Content-Security-Policy (`script-src 'self'`, no `unsafe-inline`, no `unsafe-eval`, ADR 0022) blocks injected scripts.
- **No cookies,** so no CSRF surface: the token is attached by code, only to same-origin API calls.

## Consequences

- A user who reloads the page stays signed in; a new tab asks to sign in again. That is acceptable for a demo store.
- If an XSS bug ever got past Vue and the CSP, the script could read the token for at most 15 minutes. With an `HttpOnly` cookie it could still act as the user while the page is open, but not steal the token.
- **Revisit** for a real store: add a BFF (or let the gateway issue an `HttpOnly` session cookie) with refresh token rotation. The rest of the web app would not change: only `api/client.ts` and the auth store know where the credential lives.
