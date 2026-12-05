import type { Money } from '../shared/money.js';
import type { ProductId } from './identifiers.js';
import type { Quantity } from './quantity.js';

/**
 * What the cart remembers about a product: a snapshot taken when it was added.
 * If the catalog price changes later, the line keeps the price the customer saw.
 */
export interface ProductSnapshot {
  readonly productId: ProductId;
  readonly title: string;
  readonly imageUrl: string;
  readonly unitPrice: Money;
}

export interface CartItemProps {
  readonly product: ProductSnapshot;
  readonly quantity: Quantity;
  readonly addedAt: Date;
}

/**
 * Entity inside the Cart aggregate, identified by its product id within the cart.
 * It is immutable and is only created or replaced through the Cart (the aggregate root).
 */
export class CartItem {
  private constructor(private readonly props: CartItemProps) {}

  public static create(props: CartItemProps): CartItem {
    return new CartItem(props);
  }

  public get productId(): ProductId {
    return this.props.product.productId;
  }

  public get title(): string {
    return this.props.product.title;
  }

  public get imageUrl(): string {
    return this.props.product.imageUrl;
  }

  public get unitPrice(): Money {
    return this.props.product.unitPrice;
  }

  public get quantity(): Quantity {
    return this.props.quantity;
  }

  public get addedAt(): Date {
    return this.props.addedAt;
  }

  public subtotal(): Money {
    return this.props.product.unitPrice.multiply(this.props.quantity.value);
  }

  public withQuantity(quantity: Quantity): CartItem {
    return new CartItem({ ...this.props, quantity });
  }

  /** Same product added again: quantities add up and the newest product data wins. */
  public mergeWith(product: ProductSnapshot, quantity: Quantity): CartItem {
    return new CartItem({
      product,
      quantity: this.props.quantity.add(quantity),
      addedAt: this.props.addedAt,
    });
  }
}
