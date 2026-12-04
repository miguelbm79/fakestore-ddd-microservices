# 9. Represent money as integer minor units

- Status: Accepted
- Date: 2026-12-04

## Context

Fake Store sends prices as JavaScript numbers such as `109.95`. Binary floating point cannot represent most decimal fractions exactly: `0.1 + 0.2 === 0.30000000000000004`, and `109.95 * 100 === 10994.999999999998`. Cart totals computed with floats would drift.

## Decision

- Prices are modelled by a `Money` value object that stores an **integer number of cents** plus an ISO 4217 currency code.
- Conversion from decimals happens once, at the boundary (the anti-corruption layer), with rounding and a check that the input has at most two decimals.
- API responses expose both `amount` (decimal, for display) and `amountInCents` (exact, for calculations).

## Consequences

- Arithmetic on prices is exact.
- Money with different currencies cannot be compared or added by mistake.
- Currencies with a different number of minor units (e.g. JPY has none) would need the scale stored per currency.
