import { z } from 'zod';
import { CATEGORIES, PRIORITIES, SENTIMENTS, STATUS_VALUES } from '../utils/constants.js';
import { booleanString, csvEnum, objectId, pagination } from './common.js';

const tags = z
  .array(z.string().trim().toLowerCase().min(1).max(30))
  .max(10, 'At most 10 tags')
  .transform((t) => [...new Set(t)]);

export const createTicketSchema = z.object({
  subject: z.string().trim().min(5, 'Subject must be at least 5 characters').max(200),
  description: z.string().trim().min(10, 'Please describe the issue in at least 10 characters').max(5000),
  // Optional - when omitted the AI triage picks them.
  category: z.enum(CATEGORIES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  tags: tags.optional(),
});

export const updateTicketSchema = z
  .object({
    subject: z.string().trim().min(5).max(200).optional(),
    description: z.string().trim().min(10).max(5000).optional(),
    category: z.enum(CATEGORIES).optional(),
    priority: z.enum(PRIORITIES).optional(),
    status: z.enum(STATUS_VALUES).optional(),
    tags: tags.optional(),
  })
  .refine((d) => Object.keys(d).length > 0, { message: 'Provide at least one field to update' });

export const assignTicketSchema = z.object({
  // agentId omitted / null + auto=true -> least-loaded agent is picked automatically
  agentId: objectId.nullable().optional(),
  auto: z.boolean().optional(),
});

export const rateTicketSchema = z.object({
  score: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
});

export const listTicketsQuery = z
  .object({
    ...pagination,
    search: z.string().trim().max(100).optional(),
    status: csvEnum(STATUS_VALUES),
    priority: csvEnum(PRIORITIES),
    category: csvEnum(CATEGORIES),
    sentiment: csvEnum(SENTIMENTS),
    assignedTo: z.union([z.literal('me'), z.literal('unassigned'), objectId]).optional(),
    customer: objectId.optional(),
    overdue: booleanString,
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    sortBy: z
      .enum(['createdAt', 'updatedAt', 'lastActivityAt', 'priority', 'status', 'ticketNumber', 'slaDue'])
      .default('createdAt'),
    order: z.enum(['asc', 'desc']).default('desc'),
  })
  .refine((q) => !(q.from && q.to) || q.from <= q.to, { message: '`from` must be before `to`', path: ['from'] });

export const createMessageSchema = z.object({
  body: z.string().trim().min(1, 'Message cannot be empty').max(5000),
  isInternal: z.boolean().optional().default(false),
  aiAssisted: z.boolean().optional().default(false),
});

export const listMessagesQuery = z.object({
  before: z.coerce.date().optional(), // cursor pagination: messages older than this timestamp
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
