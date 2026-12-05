import { z } from 'zod';

import { DomainError } from '../../domain/shared/domain-error.js';
import { User, UserId, Username } from '../../domain/user/user.js';

/**
 * Fake Store's user contract. Fake Store also returns the user's password in plain text,
 * plus address and phone: the schema simply does not declare them, so they are dropped
 * here and can never leak into our model, our logs or our responses.
 */
const fakeStoreUserSchema = z.object({
  id: z.number(),
  email: z.string(),
  username: z.string(),
  name: z.object({ firstname: z.string(), lastname: z.string() }),
});

export type Translation<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly reason: string };

/** Anti-corruption layer: Fake Store user JSON -> domain User. */
export function translateUser(raw: unknown): Translation<User> {
  const parsed = fakeStoreUserSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, reason: z.prettifyError(parsed.error) };
  }
  const { id, email, username, name } = parsed.data;
  try {
    return {
      ok: true,
      value: User.create({
        id: UserId.create(id),
        username: Username.create(username),
        email,
        firstName: name.firstname,
        lastName: name.lastname,
      }),
    };
  } catch (error) {
    if (error instanceof DomainError) {
      return { ok: false, reason: error.message };
    }
    throw error;
  }
}
