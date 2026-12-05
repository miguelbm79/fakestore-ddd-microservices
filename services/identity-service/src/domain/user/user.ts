import { DomainError } from '../shared/domain-error.js';

const USERNAME_PATTERN = /^[\w.-]{3,50}$/;
const MAX_NAME_LENGTH = 50;

/** Value object: the identity of a user (numeric id from the user directory). */
export class UserId {
  private constructor(public readonly value: number) {}

  public static create(value: number): UserId {
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new DomainError(`User id must be a positive integer, received ${String(value)}.`);
    }
    return new UserId(value);
  }

  public equals(other: UserId): boolean {
    return this.value === other.value;
  }

  public toString(): string {
    return String(this.value);
  }
}

/** Value object: login name. Letters, digits, dot, dash and underscore; 3 to 50 characters. */
export class Username {
  private constructor(public readonly value: string) {}

  public static create(raw: string): Username {
    const value = raw.trim();
    if (!USERNAME_PATTERN.test(value)) {
      throw new DomainError('Username must have 3 to 50 letters, digits, ".", "-" or "_".');
    }
    return new Username(value);
  }

  public equals(other: Username): boolean {
    return this.value === other.value;
  }
}

export interface UserProps {
  readonly id: UserId;
  readonly username: Username;
  readonly email: string;
  readonly firstName: string;
  readonly lastName: string;
}

/**
 * Basic e-mail shape: "local@domain.tld", no spaces, exactly one "@" and a dot inside the
 * domain. Checked with string operations instead of a regex such as
 * /^[^\s@]+@[^\s@]+\.[^\s@]+$/, which backtracks on long inputs (ReDoS, Sonar S5852).
 */
export function isValidEmail(value: string): boolean {
  const at = value.indexOf('@');
  if (at <= 0 || at !== value.lastIndexOf('@') || /\s/.test(value)) {
    return false;
  }
  const domain = value.slice(at + 1);
  return domain.slice(1, -1).includes('.');
}

function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function assertValidName(value: string, label: string): string {
  const name = value.trim();
  if (name.length === 0 || name.length > MAX_NAME_LENGTH) {
    throw new DomainError(
      `${label} must have between 1 and ${String(MAX_NAME_LENGTH)} characters.`,
    );
  }
  return name;
}

/**
 * Entity: a registered customer. Note what is NOT here: passwords. Authentication is
 * delegated to the credentials provider; this service never stores or returns secrets.
 */
export class User {
  private constructor(private readonly props: UserProps) {}

  public static create(props: UserProps): User {
    const email = props.email.trim().toLowerCase();
    if (!isValidEmail(email)) {
      throw new DomainError(`"${props.email}" is not a valid email address.`);
    }
    return new User({
      ...props,
      email,
      firstName: assertValidName(props.firstName, 'First name'),
      lastName: assertValidName(props.lastName, 'Last name'),
    });
  }

  public get id(): UserId {
    return this.props.id;
  }

  public get username(): Username {
    return this.props.username;
  }

  public get email(): string {
    return this.props.email;
  }

  public get firstName(): string {
    return this.props.firstName;
  }

  public get lastName(): string {
    return this.props.lastName;
  }

  /** "john doe" -> "John Doe". */
  public get displayName(): string {
    return [this.props.firstName, this.props.lastName]
      .flatMap((part) => part.split(/\s+/))
      .map(capitalize)
      .join(' ');
  }

  public equals(other: User): boolean {
    return this.props.id.equals(other.props.id);
  }
}
