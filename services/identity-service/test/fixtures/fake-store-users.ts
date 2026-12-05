/** Shaped like Fake Store's /users payloads, including the plain-text password they expose. */
export const johnPayload = {
  id: 1,
  email: 'john@gmail.com',
  username: 'johnd',
  password: 'm38rmF$',
  name: { firstname: 'john', lastname: 'doe' },
  address: { city: 'kilcoole', street: 'new road', number: 7682, zipcode: '12926-3874' },
  phone: '1-570-236-7033',
};

export const morPayload = {
  id: 2,
  email: 'morrison@gmail.com',
  username: 'mor_2314',
  password: '83r5^_',
  name: { firstname: 'david', lastname: 'morrison' },
  address: { city: 'kilcoole', street: 'Lovers Ln', number: 7267, zipcode: '12926-3874' },
  phone: '1-570-236-7033',
};

export const VALID_PASSWORDS: Record<string, string> = {
  johnd: johnPayload.password,
  mor_2314: morPayload.password,
};
