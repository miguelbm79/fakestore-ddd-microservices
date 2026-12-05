import type { CartRepository } from '../../domain/cart/cart-repository.js';
import type { Clock, EventPublisher, ProductCatalog } from '../ports.js';
import { AddItemToCartUseCase } from './add-item-to-cart.use-case.js';
import {
  ChangeItemQuantityUseCase,
  CheckoutCartUseCase,
  ClearCartUseCase,
  RemoveItemFromCartUseCase,
} from './cart-commands.use-cases.js';
import { GetActiveCartUseCase, ListOrderHistoryUseCase } from './cart-queries.use-cases.js';
import type { CartUseCases } from './cart-use-cases.js';

export interface CartPorts {
  readonly carts: CartRepository;
  readonly catalog: ProductCatalog;
  readonly events: EventPublisher;
  readonly clock: Clock;
}

/** Builds every use case from the ports; the same function serves production and tests. */
export function createCartUseCases(ports: CartPorts): CartUseCases {
  return {
    getActiveCart: new GetActiveCartUseCase(ports.carts),
    addItem: new AddItemToCartUseCase(ports),
    changeItemQuantity: new ChangeItemQuantityUseCase(ports),
    removeItem: new RemoveItemFromCartUseCase(ports),
    clearCart: new ClearCartUseCase(ports),
    checkout: new CheckoutCartUseCase(ports),
    listOrderHistory: new ListOrderHistoryUseCase(ports.carts),
  };
}
