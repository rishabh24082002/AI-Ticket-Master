import { config } from '../../config/env.js';
import { logger } from '../../utils/logger.js';
import { analyzeTicketClaude, describeClaudeError, suggestReplyClaude } from './claude.provider.js';
import { analyzeTicketHeuristic, suggestReplyHeuristic } from './heuristic.provider.js';

/**
 * Provider facade. Callers never care which engine answered:
 * Claude is used when configured; any failure (network, rate limit, refusal, schema mismatch)
 * transparently degrades to the heuristic engine so support work is never blocked by the AI.
 */
export const isClaudeEnabled = () => Boolean(config.ai.enabled && config.ai.apiKey && !config.isTest);

export function aiStatus() {
  return {
    enabled: config.ai.enabled,
    provider: isClaudeEnabled() ? 'claude' : 'heuristic',
    model: isClaudeEnabled() ? config.ai.model : null,
  };
}

export async function analyzeTicket(input) {
  if (isClaudeEnabled()) {
    try {
      const result = await analyzeTicketClaude(input);
      return { ...result, provider: 'claude' };
    } catch (err) {
      logger.warn(`AI triage via Claude failed (${describeClaudeError(err)}); using heuristic fallback`);
    }
  }
  return { ...analyzeTicketHeuristic(input), provider: 'heuristic', model: null };
}

export async function suggestReply(input) {
  if (isClaudeEnabled()) {
    try {
      const result = await suggestReplyClaude(input);
      return { ...result, provider: 'claude' };
    } catch (err) {
      logger.warn(`AI reply suggestion via Claude failed (${describeClaudeError(err)}); using heuristic fallback`);
    }
  }
  return { reply: suggestReplyHeuristic(input), provider: 'heuristic', model: null };
}
