import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Ticket } from '../models/Ticket.js';
import { Message } from '../models/Message.js';
import { Counter } from '../models/Counter.js';
import { analyzeTicketHeuristic } from '../services/ai/heuristic.provider.js';
import { logger } from '../utils/logger.js';

export const DEMO_PASSWORDS = { admin: 'Admin@123', agent: 'Agent@123', customer: 'Customer@123' };

const STAFF = [
  { name: 'Ava Admin', email: 'admin@supportiq.dev', role: 'admin' },
  { name: 'Priya Sharma', email: 'priya@supportiq.dev', role: 'agent' },
  { name: 'Marcus Lee', email: 'marcus@supportiq.dev', role: 'agent' },
  { name: 'Sofia Garcia', email: 'sofia@supportiq.dev', role: 'agent' },
];

const CUSTOMERS = [
  { name: 'John Carter', email: 'john@example.com' },
  { name: 'Emma Wilson', email: 'emma@example.com' },
  { name: 'Raj Patel', email: 'raj@example.com' },
  { name: 'Liam Chen', email: 'liam@example.com' },
  { name: 'Olivia Brown', email: 'olivia@example.com' },
  { name: 'Noah Kim', email: 'noah@example.com' },
];

const TEMPLATES = [
  [
    'Charged twice for my monthly subscription',
    'I was charged twice this month for the Pro plan. Please refund the duplicate payment as soon as possible.',
  ],
  [
    'Refund request for annual plan',
    'I upgraded to the annual plan by mistake and would like a refund for the difference. Thanks for your help!',
  ],
  [
    'Invoice missing company VAT number',
    'Our invoices do not show the VAT number we added in billing settings. Our finance team needs corrected invoices.',
  ],
  [
    'Cannot log in after password reset',
    'I reset my password but still cannot log in. It says invalid credentials every time and I am locked out of my account.',
  ],
  [
    '2FA codes not being accepted',
    'My authenticator app codes are rejected when I try to sign in. I am unable to access my account at all.',
  ],
  [
    'How do I change my account email?',
    'Just wondering how to change the email on my profile. I could not find the option in settings.',
  ],
  [
    'App crashes when exporting reports',
    'The desktop app crashes every time I export a report to PDF. This is the third time this week, really frustrating!!',
  ],
  [
    'Dashboard shows wrong totals',
    'The revenue widget on the dashboard shows the wrong result compared to the CSV export. Looks like a bug in the calculation.',
  ],
  [
    'Production API returning 500 errors',
    'URGENT: our production integration is down. All API calls are failing with 500 errors since this morning. This is critical for all users.',
  ],
  [
    'Webhook deliveries are delayed',
    'Webhook events arrive 10-15 minutes late which breaks our sync. Is there a known performance issue on your server?',
  ],
  [
    'Slow page loads in the analytics section',
    'The analytics pages are very slow, often more than 20 seconds to load. Timeout errors happen occasionally.',
  ],
  [
    'Feature request: dark mode',
    'It would be nice to have a dark mode option. Many on our team work late and would love this enhancement.',
  ],
  [
    'Suggestion: Slack integration for alerts',
    'Could you add support for sending alerts to Slack? It would be a great feature for our on-call team.',
  ],
  [
    'Data export missing last week of records',
    'The CSV export is missing records from the last week. We rely on this for reporting, please look into it.',
  ],
  [
    'Security concern about shared links',
    'Shared report links seem accessible without login. This looks like a potential security breach, please check immediately.',
  ],
  [
    'Question about team seat limits',
    'Quick question - how many seats are included in the Business plan and can we add more later?',
  ],
  [
    'Unable to upload files larger than 5MB',
    'Uploads fail with an error for files above 5MB. Our plan should support 50MB uploads. This is blocking our work.',
  ],
  [
    'Thank you - great onboarding experience',
    'Thanks for the excellent onboarding session yesterday, the team really appreciated it. One question: where can we find the recording?',
  ],
];

const AGENT_REPLIES = [
  "Thanks for reaching out! I'm looking into this now and will update you shortly.",
  "I've reproduced the issue and escalated it to our engineering team. I'll keep you posted.",
  'Could you share a screenshot and the approximate time this happened? That will help us investigate.',
  "Good news - we've deployed a fix. Could you confirm it works on your side?",
];
const CUSTOMER_REPLIES = [
  'Thanks, here are the details you asked for.',
  'Still happening on my side unfortunately.',
  'That fixed it, thank you so much!',
  'Any update on this? It is affecting our team.',
];
const INTERNAL_NOTES = [
  'Checked logs - correlated with the deploy on Tuesday.',
  'Customer is on an enterprise contract, handle with priority.',
  'Linked to known issue ENG-482.',
];

function prng(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

export async function seed({ ticketCount = 72 } = {}) {
  const rand = prng(42);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const HOUR = 3600_000;
  const now = Date.now();

  await Promise.all([
    User.deleteMany({}),
    Ticket.deleteMany({}),
    Message.deleteMany({}),
    Counter.deleteMany({}),
  ]);

  const staff = [];
  for (const s of STAFF)
    staff.push(await User.create({ ...s, password: DEMO_PASSWORDS[s.role], lastLoginAt: new Date() }));
  const customers = [];
  for (const c of CUSTOMERS)
    customers.push(await User.create({ ...c, password: DEMO_PASSWORDS.customer, role: 'customer' }));
  const agents = staff.filter((u) => u.role === 'agent');

  const tickets = [];
  const messages = [];

  for (let i = 0; i < ticketCount; i += 1) {
    const [subject, description] = pick(TEMPLATES);
    const customer = pick(customers);
    const createdAt = new Date(now - rand() * 45 * 24 * HOUR);
    const ageHours = (now - createdAt.getTime()) / HOUR;
    const analysis = analyzeTicketHeuristic({ subject, description });

    const r = rand();
    let status;
    if (ageHours > 24 * 7)
      status = r < 0.55 ? 'closed' : r < 0.85 ? 'resolved' : r < 0.93 ? 'waiting_on_customer' : 'in_progress';
    else if (ageHours > 24)
      status = r < 0.3 ? 'resolved' : r < 0.55 ? 'waiting_on_customer' : r < 0.85 ? 'in_progress' : 'open';
    else status = r < 0.5 ? 'open' : r < 0.8 ? 'in_progress' : 'waiting_on_customer';

    const assignee = status === 'open' && rand() < 0.7 ? null : pick(agents);
    const firstResponseAt = assignee ? new Date(createdAt.getTime() + (0.2 + rand() * 30) * HOUR) : undefined;
    const done = status === 'resolved' || status === 'closed';
    const resolvedAt = done
      ? new Date(Math.min(now, createdAt.getTime() + (2 + rand() * 110) * HOUR))
      : undefined;

    const ticket = new Ticket({
      ticketNumber: `TKT-${1001 + i}`,
      subject,
      description,
      category: analysis.category,
      priority: analysis.priority,
      status,
      customer: customer._id,
      assignedTo: assignee?._id ?? null,
      tags: analysis.keywords.slice(0, 2),
      ai: {
        status: 'completed',
        provider: 'heuristic',
        summary: analysis.summary,
        sentiment: analysis.sentiment,
        sentimentScore: analysis.sentimentScore,
        suggestedCategory: analysis.category,
        suggestedPriority: analysis.priority,
        keywords: analysis.keywords,
        analyzedAt: createdAt,
      },
      firstResponseAt: firstResponseAt && firstResponseAt.getTime() < now ? firstResponseAt : undefined,
      resolvedAt,
      closedAt: status === 'closed' ? resolvedAt : undefined,
      rating:
        done && rand() < 0.6
          ? { score: Math.min(5, 2 + Math.floor(rand() * 4) + (rand() < 0.4 ? 1 : 0)), ratedAt: resolvedAt }
          : undefined,
      createdAt,
      updatedAt: resolvedAt ?? new Date(Math.min(now, createdAt.getTime() + 2 * HOUR)),
      lastActivityAt: resolvedAt ?? new Date(Math.min(now, createdAt.getTime() + 2 * HOUR)),
      history: [{ action: 'created', by: customer._id, to: 'open', at: createdAt }],
    });
    if (assignee)
      ticket.history.push({
        action: 'assigned',
        from: null,
        to: assignee._id,
        by: staff[0]._id,
        at: createdAt,
      });
    if (status !== 'open')
      ticket.history.push({
        action: 'status',
        from: 'open',
        to: status,
        by: assignee?._id,
        at: ticket.updatedAt,
      });
    await ticket.validate();
    tickets.push(ticket);

    let t = createdAt.getTime();
    if (ticket.firstResponseAt) {
      const turns = 1 + Math.floor(rand() * 4);
      for (let k = 0; k < turns; k += 1) {
        const fromAgent = k % 2 === 0;
        t = k === 0 ? ticket.firstResponseAt.getTime() : t + (0.5 + rand() * 12) * HOUR;
        if (t > now) break;
        messages.push({
          ticket: ticket._id,
          sender: fromAgent ? assignee._id : customer._id,
          body: fromAgent ? pick(AGENT_REPLIES) : pick(CUSTOMER_REPLIES),
          isInternal: false,
          aiAssisted: fromAgent && rand() < 0.35,
          createdAt: new Date(t),
          updatedAt: new Date(t),
        });
      }
      if (rand() < 0.3) {
        messages.push({
          ticket: ticket._id,
          sender: assignee._id,
          body: pick(INTERNAL_NOTES),
          isInternal: true,
          aiAssisted: false,
          createdAt: new Date(t + HOUR),
          updatedAt: new Date(t + HOUR),
        });
      }
    }
  }

  const counts = new Map();
  for (const m of messages) counts.set(m.ticket.toString(), (counts.get(m.ticket.toString()) ?? 0) + 1);
  for (const tk of tickets) tk.messageCount = counts.get(tk._id.toString()) ?? 0;

  await Ticket.bulkSave(tickets, { timestamps: false });
  if (messages.length) await Message.collection.insertMany(messages);
  await Counter.create({ _id: 'ticket', seq: 1000 + ticketCount });

  logger.info(
    `Seeded ${staff.length + customers.length} users, ${tickets.length} tickets, ${messages.length} messages`,
  );
  return { users: staff.length + customers.length, tickets: tickets.length, messages: messages.length };
}

export async function seedIfEmpty() {
  if (await User.estimatedDocumentCount()) return null;
  return seed();
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { connectDB, disconnectDB } = await import('../config/db.js');
  try {
    await connectDB();
    await seed();
    logger.info('Demo accounts:');
    logger.info(`  admin     admin@supportiq.dev  / ${DEMO_PASSWORDS.admin}`);
    logger.info(`  agent     priya@supportiq.dev  / ${DEMO_PASSWORDS.agent}`);
    logger.info(`  customer  john@example.com     / ${DEMO_PASSWORDS.customer}`);
  } catch (err) {
    logger.error('Seeding failed:', err);
    process.exitCode = 1;
  } finally {
    await disconnectDB();
    await mongoose.disconnect();
  }
}
