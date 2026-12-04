import { z } from 'zod';

/**
 * Fake Store's product contract, as THEY define it. We only declare the fields we use;
 * unknown fields are ignored (tolerant reader), so new fields on their side never break us.
 */
export const fakeStoreProductSchema = z.object({
  id: z.number(),
  title: z.string(),
  price: z.number(),
  description: z.string(),
  category: z.string(),
  image: z.string(),
  rating: z.object({ rate: z.number(), count: z.number() }).optional(),
});

export type FakeStoreProduct = z.infer<typeof fakeStoreProductSchema>;
