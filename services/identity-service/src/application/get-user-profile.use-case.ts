import { NotFoundError } from '@fakestore/service-kit/errors';

import type { UserDirectory } from '../domain/user/user-directory.js';
import { UserId } from '../domain/user/user.js';
import { toUserView, type UserView } from './user-view.js';

export interface GetUserProfileInput {
  readonly userId: number;
}

export class GetUserProfileUseCase {
  constructor(private readonly users: UserDirectory) {}

  public async execute({ userId }: GetUserProfileInput): Promise<UserView> {
    const id = UserId.create(userId);
    const user = await this.users.findById(id);
    if (!user) {
      throw new NotFoundError(`User ${id.toString()} was not found.`);
    }
    return toUserView(user);
  }
}
