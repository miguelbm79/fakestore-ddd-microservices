# 13. Own JWT access tokens signed with RS256 and published as JWKS

- Status: Accepted
- Date: 2026-12-05

## Context

Fake Store validates credentials at `POST /auth/login` and returns its own token. Its `/users` endpoints also return each user's password in plain text. We need tokens the gateway can verify on every request, with claims, lifetime and keys under our control.

## Decision

- The **identity service** delegates the credential check to Fake Store, discards Fake Store's token and issues **its own access token** (JWT).
- Tokens are signed with **RS256** (asymmetric): only the identity service holds the private key; anyone can verify with the public key.
- The public key is published as a **JSON Web Key Set** at `GET /.well-known/jwks.json`. The key id (`kid`) is the key's thumbprint, so rotating the key changes the id automatically.
- Claims: `sub` (user id), `iss`, `aud`, `iat`, `exp` (15 minutes), `jti`, plus `username` and `name` for display.
- The gateway verifies signature, issuer, audience, expiry and algorithm (`RS256` only) **locally**, caching the JWKS. It refetches keys when an unknown `kid` appears.
- The private key comes from `JWT_PRIVATE_KEY` and is **required in production**. In development a temporary key is generated at startup.
- The anti-corruption layer never maps Fake Store's passwords, addresses or phones. Login errors are the same for unknown users and wrong passwords.

## Alternatives considered

- **Forwarding Fake Store's token:** we would depend on its format and could not verify it ourselves.
- **HS256 (shared secret):** simpler, but every verifier would hold a secret able to create tokens.
- **Opaque tokens + introspection call:** easy revocation, but one extra call to identity per request.

## Consequences

- Protected routes keep working while the identity service is down, as long as the gateway has the keys cached. This was verified end to end.
- A token cannot be revoked before it expires. Short lifetimes limit the risk. Refresh tokens and revocation are left for a later iteration.
