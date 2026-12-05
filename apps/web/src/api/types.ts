import type { components } from './schema';

type Schemas = components['schemas'];

export type Money = Schemas['Money'];
export type Product = Schemas['Product'];
export type Cart = Schemas['Cart'];
export type CartItem = Schemas['CartItem'];
export type UserProfile = Schemas['UserProfile'];
export type LoginResult = Schemas['LoginResult'];
