import type { ProviderId, RuntimeId } from '@bytelight/shared';
import type { AgentRuntimeEvent, AgentTurnInput } from './types.js';
import { delegateWebSearchToCodex } from '../codex-web-delegation.js';
import { GeminiCliRuntime, GEMINI_CLI_CAPABILITIES } from './gemini-cli.js';

/** Antigravity is the Google-subscription identity for the native Gemini CLI
 * lane. One implementation now owns vision, streaming, sessions and Virelle
 * MCP hands; explicit web requests still receive the narrow Codex handoff. */
export const ANTIGRAVITY_CLI_CAPABILITIES = GEMINI_CLI_CAPABILITIES;

export function requestsLiveWeb(text: string): boolean {
  return /\b(search|browse|look\s*up|google|research|check|verify)\b.{0,40}\b(web|internet|online|latest|current|today|news|source|sources)\b/i.test(text)
    || /\b(latest|current|today(?:'s)?|breaking)\b.{0,50}\b(news|price|schedule|score|weather|information|info|update)\b/i.test(text);
}

export function withWebResearchPacket(input: AgentTurnInput, packet: string): AgentTurnInput {
  const latestIndex = [...input.messages].map((message, index) => ({ message, index }))
    .reverse().find(({ message }) => message.role === 'user')?.index;
  if (latestIndex === undefined) return input;
  const messages = input.messages.map((message, index) => index === latestIndex ? {
    ...message,
    content: `${message.content}\n\n[CODEX LIVE-WEB RESEARCH PACKET]\n${packet}\n[END CODEX LIVE-WEB RESEARCH PACKET]\nUse this sourced packet to answer in your own voice and cite its direct links. Do not claim you personally browsed.`,
  } : message);
  return { ...input, messages };
}

export class AntigravityCliRuntime extends GeminiCliRuntime {
  readonly id: RuntimeId = 'antigravity-cli';
  readonly providerId: ProviderId = 'antigravity';

  constructor(private readonly webDelegate: (query: string) => Promise<string> = delegateWebSearchToCodex) { super(); }

  async *runTurn(input: AgentTurnInput): AsyncIterable<AgentRuntimeEvent> {
    const latest = [...input.messages].reverse().find((message) => message.role === 'user')?.content ?? '';
    if (!requestsLiveWeb(latest)) {
      yield* super.runTurn(input);
      return;
    }
    let packet: string;
    try { packet = await this.webDelegate(latest); }
    catch (error) {
      packet = `Live-web delegation failed: ${error instanceof Error ? error.message : String(error)}. Tell the owner plainly that the search failed; do not answer from memory as if it were current.`;
    }
    yield* super.runTurn(withWebResearchPacket(input, packet));
  }
}
