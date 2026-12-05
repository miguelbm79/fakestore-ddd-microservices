# 10. Cart aggregate design

- Status: Accepted
- Date: 2026-12-05

## Context

The cart is where the business rules of the store live. Rules must hold no matter which endpoint, script or future consumer changes a cart, and concurrent requests must not corrupt it.

## Decision

`Cart` is an **aggregate root** that owns its `CartItem` entities. Code outside the aggregate never changes an item directly; it asks the cart (`addItem`, `changeItemQuantity`, `removeItem`, `clear`, `checkout`).

Invariants enforced by the aggregate:

| Rule                                       | Error (HTTP)                   |
| ------------------------------------------ | ------------------------------ |
| 1 to 10 units per product                  | `InvalidQuantityError` (422)   |
| At most 20 different products per cart     | `CartProductLimitError` (422)  |
| Every price uses the cart currency         | `CurrencyMismatchError` (422)  |
| An empty cart cannot be checked out        | `EmptyCartCheckoutError` (422) |
| A checked-out cart is read-only            | `CartNotActiveError` (409)     |
| Changing a product that is not in the cart | `ItemNotInCartError` (404)     |
| One ACTIVE cart per customer               | Database unique index → 409    |

Other decisions:

- **Price snapshot:** an item stores the title, image and unit price at the moment it was added. The price comes from the catalog service, never from the client. Adding the same product again merges quantities and refreshes the snapshot.
- **References by id:** the cart holds a `ProductId`, not a catalog `Product`; each bounded context keeps its own model.
- **Domain events** (`CartCreated`, `CartItemAdded`, `CartItemQuantityChanged`, `CartItemRemoved`, `CartCleared`, `CartCheckedOut`) are recorded by the aggregate and published by the application layer **after** the cart is saved.
- **Time is injected** (`Clock` port), so the domain never calls `new Date()` and tests control time.
- HTTP validates the **shape** of the input (400); the domain validates **business rules** (422).

## Consequences

- Rules are tested with fast unit tests on the aggregate, without HTTP or a database.
- The aggregate is saved and loaded as a whole (see ADR 0011).
- Events are currently published in-process (logged). If saving succeeds and publishing fails, events are lost; a transactional outbox would solve this when a message broker is introduced.
