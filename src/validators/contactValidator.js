import { z } from 'zod';

export const contactSchema = z.object({
  name: z.string().trim().min(1, 'Name is required.').max(100, 'Name must be 100 characters or fewer.'),
  email: z.string().trim().email('Enter a valid email address.').max(254, 'Email must be 254 characters or fewer.'),
  message: z.string().trim().min(1, 'Message is required.').max(3000, 'Message must be 3000 characters or fewer.')
}).strict();

export const contactStatusSchema = z.object({
  status: z.enum(['new', 'contacted', 'closed'], { error: 'Status must be new, contacted, or closed.' })
}).strict();
