import type { User, UserId, Username } from './user.js';

/** Port: where registered users live (Fake Store today, a database or an IdP tomorrow). */
export interface UserDirectory {
  findById(id: UserId): Promise<User | null>;
  findByUsername(username: Username): Promise<User | null>;
}
