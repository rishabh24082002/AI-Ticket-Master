import { describe, expect, it } from 'vitest';
import { analyzeTicketHeuristic, suggestReplyHeuristic } from '../src/services/ai/heuristic.provider.js';
import { aiStatus } from '../src/services/ai/index.js';

describe('heuristic AI provider', () => {
  const analyze = (subject, description) => analyzeTicketHeuristic({ subject, description });

  it.each([
    ['Refund for double charge', 'My card was charged twice for the subscription', 'billing'],
    ['Locked out of my account', 'Password reset does not let me log in', 'account'],
    ['App crashes on export', 'The app crashes with an exception every time', 'bug'],
    ['Webhook timeouts', 'Our API integration gets timeout errors from your server', 'technical'],
    ['Feature suggestion', 'It would be nice to add support for dark mode', 'feature_request'],
    ['Hello', 'Just saying hi to the team', 'general'],
  ])('classifies "%s" as %s', (subject, description, expected) => {
    expect(analyze(subject, description).category).toBe(expected);
  });

  it('detects urgency and frustration and escalates priority', () => {
    expect(analyze('Production down', 'Outage affecting all users, critical').priority).toBe('urgent');
    const angry = analyze('Export broken AGAIN', 'This is the third time, totally UNACCEPTABLE!!');
    expect(angry.sentiment).toBe('frustrated');
    expect(['high', 'urgent']).toContain(angry.priority);
    expect(angry.sentimentScore).toBeLessThan(0);
  });

  it('treats questions and feature requests as low priority, praise as positive', () => {
    const q = analyze('Question about seats', 'How do I add more seats? Thanks, the product is great');
    expect(q.priority).toBe('low');
    expect(q.sentiment).toBe('positive');
  });

  it('produces a bounded summary and keywords', () => {
    const r = analyze('Slow dashboard', `${'The dashboard is slow. '.repeat(30)}`);
    expect(r.summary.length).toBeLessThan(200);
    expect(r.keywords.length).toBeLessThanOrEqual(5);
    expect(r.sentimentScore).toBeGreaterThanOrEqual(-1);
    expect(r.sentimentScore).toBeLessThanOrEqual(1);
  });

  it('drafts an empathetic reply for unhappy customers', () => {
    const reply = suggestReplyHeuristic({
      ticket: { subject: 'Charged twice', category: 'billing', ai: { sentiment: 'frustrated' } },
      customerName: 'Jane Doe',
      agentName: 'Priya',
    });
    expect(reply).toMatch(/^Hi Jane,/);
    expect(reply).toContain("I'm sorry");
    expect(reply).toContain('Priya');
  });

  it('reports heuristic provider when no API key is configured', () => {
    expect(aiStatus().provider).toBe('heuristic');
  });
});
