/**
 * Domain events: facts that already happened, named in the past tense.
 * Other parts of the system (or other services) can react to them without the Cart
 * knowing who listens.
 */
interface CartEventBase {
  readonly cartId: string;
  readonly customerId: number;
  readonly occurredAt: Date;
}

export type CartEvent =
  | (CartEventBase & { readonly type: 'CartCreated' })
  | (CartEventBase & {
      readonly type: 'CartItemAdded';
      readonly productId: number;
      readonly quantity: number;
      readonly unitPriceInCents: number;
    })
  | (CartEventBase & {
      readonly type: 'CartItemQuantityChanged';
      readonly productId: number;
      readonly quantity: number;
    })
  | (CartEventBase & { readonly type: 'CartItemRemoved'; readonly productId: number })
  | (CartEventBase & { readonly type: 'CartCleared' })
  | (CartEventBase & {
      readonly type: 'CartCheckedOut';
      readonly totalInCents: number;
      readonly currency: string;
      readonly totalQuantity: number;
    });

export type CartEventType = CartEvent['type'];
