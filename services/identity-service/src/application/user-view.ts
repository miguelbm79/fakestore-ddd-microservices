import type { User } from '../domain/user/user.js';

/** Public profile of a user. Deliberately excludes passwords, addresses and phone numbers. */
export interface UserView {
  readonly id: number;
  readonly username: string;
  readonly email: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly displayName: string;
}

export function toUserView(user: User): UserView {
  return {
    id: user.id.value,
    username: user.username.value,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    displayName: user.displayName,
  };
}
