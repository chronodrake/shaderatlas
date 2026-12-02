import { z } from 'zod';
import {
  families,
  licenses,
  difficulties,
  runtimes,
  engines,
} from '../validation/effect';
export const searchSchema = z.object({
  q: z.string().trim().max(160).optional(),
  family: z.enum(families).optional(),
  runtime: z.enum(runtimes).optional(),
  license: z.enum(licenses).optional(),
  difficulty: z.enum(difficulties).optional(),
  engine: z.enum(engines).optional(),
  commercial: z.enum(['true', 'false']).optional(),
  sort: z.enum(['relevance', 'newest', 'frameMs']).default('relevance'),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type Search = z.infer<typeof searchSchema>;
