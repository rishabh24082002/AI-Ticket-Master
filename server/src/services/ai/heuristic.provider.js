import { PRIORITIES } from '../../utils/constants.js';

const CATEGORY_KEYWORDS = {
  billing: [
    'invoice',
    'charge',
    'charged',
    'refund',
    'payment',
    'billing',
    'subscription',
    'price',
    'card',
    'plan',
    'receipt',
    'upgrade',
    'downgrade',
  ],
  account: [
    'login',
    'log in',
    'password',
    'account',
    'sign in',
    'signin',
    '2fa',
    'locked',
    'username',
    'profile',
    'verify',
    'verification',
    'reset',
  ],
  bug: [
    'bug',
    'crash',
    'crashes',
    'broken',
    'glitch',
    'exception',
    'stack trace',
    'freezes',
    'wrong result',
    'unexpected',
  ],
  technical: [
    'api',
    'integration',
    'configure',
    'setup',
    'install',
    'slow',
    'timeout',
    'error',
    'server',
    'sync',
    'webhook',
    'performance',
    'deploy',
  ],
  feature_request: [
    'feature',
    'suggest',
    'suggestion',
    'would be nice',
    'add support',
    'enhancement',
    'wish',
    'could you add',
    'request',
  ],
};

const URGENT = [
  'urgent',
  'asap',
  'immediately',
  'production down',
  'outage',
  'security',
  'breach',
  'data loss',
  'critical',
  'emergency',
  'all users',
  'site is down',
];
const HIGH = [
  'not working',
  'broken',
  'blocked',
  "can't",
  'cannot',
  'unable',
  'error',
  'failed',
  'fails',
  'charged twice',
  'locked out',
];
const LOW = [
  'question',
  'how do i',
  'how to',
  'feature',
  'suggestion',
  'just wondering',
  'curious',
  'would be nice',
];

const NEGATIVE = [
  'bad',
  'terrible',
  'awful',
  'poor',
  'disappointed',
  'problem',
  'issue',
  'error',
  'broken',
  'fail',
  'wrong',
  'not working',
  'unhappy',
  'annoying',
];
const FRUSTRATED = [
  'unacceptable',
  'ridiculous',
  'worst',
  'frustrated',
  'frustrating',
  'angry',
  'furious',
  'still not',
  'again',
  'third time',
  'cancel my',
  'waste of',
  'fed up',
];
const POSITIVE = [
  'thanks',
  'thank you',
  'great',
  'love',
  'appreciate',
  'awesome',
  'excellent',
  'helpful',
  'happy',
  'perfect',
];

const STOPWORDS = new Set(
  [
    'the a an and or but if is are was were be been to of in on for with at by from ',
    'this that it its i my me we our you your they them he she not no do does did ',
    'have has had can could would should will just so as up out about into than then ',
    'there here when what which who how why all any some more very also get got ',
    'please hi hello thanks thank',
  ]
    .join('')
    .split(' '),
);

const count = (text, words) => words.reduce((n, w) => n + (text.includes(w) ? 1 : 0), 0);

export function analyzeTicketHeuristic({ subject, description, messages = [] }) {
  const raw = `${subject}\n${description}\n${messages.map((m) => m.body).join('\n')}`;
  const text = raw.toLowerCase();

  const subj = subject.toLowerCase();
  let category = 'general';
  let best = 0;
  for (const [cat, words] of Object.entries(CATEGORY_KEYWORDS)) {
    const score = count(text, words) + count(subj, words);
    if (score > best) {
      best = score;
      category = cat;
    }
  }

  const neg = count(text, NEGATIVE);
  const fru =
    count(text, FRUSTRATED) +
    (/!{2,}/.test(raw) ? 1 : 0) +
    ((raw.match(/\b[A-Z]{4,}\b/g) ?? []).length >= 2 ? 1 : 0);
  const pos = count(text, POSITIVE);
  let sentiment = 'neutral';
  if (fru >= 1 && fru + neg > pos) sentiment = 'frustrated';
  else if (neg > pos) sentiment = 'negative';
  else if (pos > neg) sentiment = 'positive';
  const sentimentScore = Math.max(
    -1,
    Math.min(1, Number(((pos - neg - 2 * fru) / Math.max(3, pos + neg + fru)).toFixed(2))),
  );

  let priority = 'medium';
  if (count(text, URGENT) > 0) priority = 'urgent';
  else if (count(text, HIGH) > 0) priority = 'high';
  else if (count(text, LOW) > 0) priority = 'low';
  if (sentiment === 'frustrated' && priority !== 'urgent') {
    priority = PRIORITIES[PRIORITIES.indexOf(priority) + 1];
  }

  const freq = new Map();
  for (const word of text.match(/[a-z][a-z0-9-]{2,}/g) ?? []) {
    if (!STOPWORDS.has(word)) freq.set(word, (freq.get(word) ?? 0) + 1);
  }
  const keywords = [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([w]) => w);

  const firstSentence = description.split(/(?<=[.!?])\s+/)[0].trim();
  const summary = `${subject.trim()}: ${firstSentence.length > 160 ? `${firstSentence.slice(0, 157)}...` : firstSentence}`;

  return { summary, sentiment, sentimentScore, category, priority, keywords };
}

const REPLY_OPENERS = {
  billing: "I've reviewed your billing concern and I'm looking into the charges on your account.",
  account: "I understand how disruptive account access issues are - let's get you back in.",
  bug: "Thank you for reporting this - I've passed the details to our engineering team to reproduce it.",
  technical: "Thanks for the detailed report. I'm investigating the technical issue you described.",
  feature_request: 'Thank you for the suggestion - feedback like this directly shapes our roadmap.',
  general: 'Thanks for reaching out to us.',
};

export function suggestReplyHeuristic({ ticket, customerName, agentName }) {
  const first = (customerName ?? 'there').split(' ')[0];
  const empathy =
    ticket.ai?.sentiment === 'frustrated' || ticket.ai?.sentiment === 'negative'
      ? "I'm sorry for the trouble this has caused, and I appreciate your patience. "
      : '';
  const opener = REPLY_OPENERS[ticket.category] ?? REPLY_OPENERS.general;
  return [
    `Hi ${first},`,
    '',
    `${empathy}${opener}`,
    '',
    `Regarding "${ticket.subject}", could you share any additional details (screenshots, timestamps, or steps to reproduce) that might help? I'll keep you updated on the progress here.`,
    '',
    'Best regards,',
    agentName ?? 'Support Team',
  ].join('\n');
}
