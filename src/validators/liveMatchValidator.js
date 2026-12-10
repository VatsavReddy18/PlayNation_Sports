import { z } from 'zod';

export const scoreChangeSchema = z.object({
  side: z.enum(['a', 'b']),
  delta: z.union([z.literal(1), z.literal(-1)])
}).strict();

export const scoreResetSchema = z.object({ side: z.enum(['a', 'b']) }).strict();
