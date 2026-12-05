import type { AddItemToCartUseCase } from './add-item-to-cart.use-case.js';
import type {
  ChangeItemQuantityUseCase,
  CheckoutCartUseCase,
  ClearCartUseCase,
  RemoveItemFromCartUseCase,
} from './cart-commands.use-cases.js';
import type { GetActiveCartUseCase, ListOrderHistoryUseCase } from './cart-queries.use-cases.js';

/** Everything the cart service offers to the outside world (inbound ports). */
export interface CartUseCases {
  readonly getActiveCart: GetActiveCartUseCase;
  readonly addItem: AddItemToCartUseCase;
  readonly changeItemQuantity: ChangeItemQuantityUseCase;
  readonly removeItem: RemoveItemFromCartUseCase;
  readonly clearCart: ClearCartUseCase;
  readonly checkout: CheckoutCartUseCase;
  readonly listOrderHistory: ListOrderHistoryUseCase;
}
