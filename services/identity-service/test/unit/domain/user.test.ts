import { describe, expect, it } from 'vitest';

import { DomainError } from '../../../src/domain/shared/domain-error.js';
import { isValidEmail, User, UserId, Username } from '../../../src/domain/user/user.js';

function aUser(
  overrides: Partial<{ email: string; firstName: string; lastName: string }> = {},
): User {
  return User.create({
    id: UserId.create(1),
    username: Username.create('johnd'),
    email: 'John@Gmail.com',
    firstName: 'john',
    lastName: 'doe',
    ...overrides,
  });
}

describe('UserId', () => {
  it('accepts positive integers and compares by value', () => {
    expect(UserId.create(3).equals(UserId.create(3))).toBe(true);
    expect(UserId.create(3).toString()).toBe('3');
  });

  it.each([0, -1, 2.5])('rejects %s', (value) => {
    expect(() => UserId.create(value)).toThrow(DomainError);
  });
});

describe('Username', () => {
  it('accepts letters, digits, dots, dashes and underscores', () => {
    expect(Username.create(' mor_2314 ').value).toBe('mor_2314');
    expect(Username.create('a.b-c').equals(Username.create('a.b-c'))).toBe(true);
  });

  it.each(['ab', 'with space', 'x'.repeat(51), 'drop;table'])('rejects "%s"', (value) => {
    expect(() => Username.create(value)).toThrow(DomainError);
  });
});

describe('User', () => {
  it('normalizes the email and builds a display name', () => {
    const user = aUser({ lastName: 'van  der berg' });

    expect(user.email).toBe('john@gmail.com');
    expect(user.displayName).toBe('John Van Der Berg');
    expect(user.firstName).toBe('john');
  });

  it('rejects an invalid email', () => {
    expect(() => aUser({ email: 'not-an-email' })).toThrow(DomainError);
  });

  it.each([
    { firstName: '', lastName: 'doe' },
    { firstName: 'john', lastName: 'x'.repeat(51) },
  ])('rejects invalid names', (names) => {
    expect(() => aUser(names)).toThrow(DomainError);
  });

  it('is identified by its id', () => {
    expect(aUser().equals(aUser({ firstName: 'johnny' }))).toBe(true);
    expect(aUser().username.value).toBe('johnd');
    expect(aUser().id.value).toBe(1);
  });
});

describe('isValidEmail', () => {
  it.each(['john@gmail.com', 'john.doe@mail.example.co', 'a@b.c.'])('accepts %j', (email) => {
    expect(isValidEmail(email)).toBe(true);
  });

  it.each([
    'not-an-email',
    '@gmail.com',
    'john@',
    'john@gmail',
    'john@.com',
    'john@gmail.',
    'jo hn@gmail.com',
    'a@b@c.com',
  ])('rejects %j', (email) => {
    expect(isValidEmail(email)).toBe(false);
  });

  it('answers quickly for hostile input that makes backtracking regexes explode', () => {
    const hostile = `a@${'a'.repeat(100_000)}@`;

    expect(isValidEmail(hostile)).toBe(false);
  });
});
