import type { CategoryName } from '../category/category-name.js';
import { DomainError } from '../shared/domain-error.js';
import type { Money } from './money.js';
import type { ProductId } from './product-id.js';
import type { Rating } from './rating.js';

const MAX_TITLE_LENGTH = 200;

export interface ProductProps {
  readonly id: ProductId;
  readonly title: string;
  readonly description: string;
  readonly price: Money;
  readonly category: CategoryName;
  readonly imageUrl: string;
  readonly rating: Rating;
}

function isHttpUrl(value: string): boolean {
  if (!URL.canParse(value)) {
    return false;
  }
  const { protocol } = new URL(value);
  return protocol === 'https:' || protocol === 'http:';
}

/**
 * Entity: a product has an identity (ProductId). Two products are the same product
 * when their ids are equal, even if other attributes differ.
 */
export class Product {
  private constructor(private readonly props: ProductProps) {}

  public static create(props: ProductProps): Product {
    const title = props.title.trim();
    if (title.length === 0 || title.length > MAX_TITLE_LENGTH) {
      throw new DomainError(
        `Product title must have between 1 and ${MAX_TITLE_LENGTH} characters.`,
      );
    }
    if (!isHttpUrl(props.imageUrl)) {
      throw new DomainError(`Product image must be an http(s) URL, received "${props.imageUrl}".`);
    }
    return new Product({ ...props, title, description: props.description.trim() });
  }

  public get id(): ProductId {
    return this.props.id;
  }

  public get title(): string {
    return this.props.title;
  }

  public get description(): string {
    return this.props.description;
  }

  public get price(): Money {
    return this.props.price;
  }

  public get category(): CategoryName {
    return this.props.category;
  }

  public get imageUrl(): string {
    return this.props.imageUrl;
  }

  public get rating(): Rating {
    return this.props.rating;
  }

  public belongsTo(category: CategoryName): boolean {
    return this.props.category.equals(category);
  }

  public equals(other: Product): boolean {
    return this.props.id.equals(other.props.id);
  }
}
