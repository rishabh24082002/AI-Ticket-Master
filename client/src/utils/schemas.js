import { z } from 'zod';

/** Client-side schemas mirror the API's rules, so users get instant feedback before a round-trip. */
const email = z.string().trim().min(1, 'Email is required').pipe(z.email('Enter a valid email address'));
const password = z
  .string()
  .min(8, 'At least 8 characters')
  .regex(/[A-Za-z]/, 'Must contain a letter')
  .regex(/\d/, 'Must contain a number');

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Password is required'),
});

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
    email,
    password,
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, { message: 'Passwords do not match', path: ['confirmPassword'] });

export const ticketSchema = z.object({
  subject: z.string().trim().min(5, 'Subject must be at least 5 characters').max(200),
  description: z.string().trim().min(10, 'Please describe the issue in at least 10 characters').max(5000),
  category: z.string().optional(),
  priority: z.string().optional(),
});

export const userSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email,
  password,
  role: z.enum(['admin', 'agent', 'customer']),
});

export const profileSchema = z.object({ name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80) });

export const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: password,
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, { message: 'Passwords do not match', path: ['confirmPassword'] });
