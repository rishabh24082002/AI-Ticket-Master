import { z } from 'zod';
import { ROLE_VALUES } from '../utils/constants.js';
import { booleanString, email, pagination, password } from './common.js';

export const createUserSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email,
  password,
  role: z.enum(ROLE_VALUES).default('agent'),
});

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    role: z.enum(ROLE_VALUES).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, { message: 'Provide at least one field to update' });

export const listUsersQuery = z.object({
  ...pagination,
  role: z.enum(ROLE_VALUES).optional(),
  isActive: booleanString,
  search: z.string().trim().max(100).optional(),
  sortBy: z.enum(['createdAt', 'name', 'email', 'role', 'lastLoginAt']).default('createdAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
});
