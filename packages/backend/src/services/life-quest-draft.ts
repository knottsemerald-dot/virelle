import type Database from 'better-sqlite3';
import { recentCompanionChat, runNativeDraft } from './boss-companion.js';
import { QuestError, validDraft, type QuestDraft } from './life-quests.js';

export function questDraftPrompt(dump: string) {
  return `Turn this brain dump into separate Daily Quests. Return only JSON: {"quests":[{"title":"short playful Virelle fantasy title","task":"plain concrete action","category":"artistry|vitality|dominion|lore|revelry|veil|bonds","xp":5|10|20|30}]}. Use one primary category per quest. XP measures resistance: 5 easy, 10 some effort, 20 hard/avoided, 30 major. Preserve every actual task, but do not invent obligations. Split only genuinely compound tasks. Maximum 12 quests. No shame, advice, commentary, markdown, or reward text. Brain dump: ${JSON.stringify(dump)}`;
}

/** The model's answer as checked quest drafts. Throws when it is not the JSON asked for. */
export function parseQuestDrafts(text: string): QuestDraft[] {
  const json = JSON.parse(text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''));
  if (!Array.isArray(json?.quests) || json.quests.length < 1 || json.quests.length > 12) throw new Error('not a quest list');
  return json.quests.map(validDraft);
}

const HELPER_SYSTEM = 'You sort a brain dump into separate quests for a personal quest log. Reply with the JSON asked for and nothing else.';

/** Who can sort a brain dump: the chat model she has selected, then the house helper as a second try. */
export interface QuestDraftRunners {
  native: (prompt: string, signal: AbortSignal) => Promise<string>;
  helper: (prompt: string) => Promise<string>;
}

function houseRunners(db: Database.Database): QuestDraftRunners {
  return {
    native: (prompt, signal) => runNativeDraft(recentCompanionChat(db), prompt, signal),
    // The same signed-in helper that names realms and writes the home scene. The
    // selected chat model's private-draft path fails on the Claude lane, and the
    // Forge used to stop there; the helper keeps the Forge working either way.
    helper: async (prompt) => {
      const [{ runHelperPrompt }, { NARRATOR_ENGINE }] = await Promise.all([import('./memory-extraction.js'), import('./adventure.js')]);
      return runHelperPrompt(NARRATOR_ENGINE, HELPER_SYSTEM, prompt);
    },
  };
}

export async function draftLifeQuests(db: Database.Database, raw: unknown, runners: QuestDraftRunners = houseRunners(db)): Promise<QuestDraft[]> {
  if (typeof raw !== 'string' || !raw.trim() || raw.length > 4000) throw new QuestError('Enter a brain dump up to 4,000 characters.');
  const prompt = questDraftPrompt(raw.trim());
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120_000);
  try {
    try {
      return parseQuestDrafts(await runners.native(prompt, controller.signal));
    } catch (error) {
      if (error instanceof QuestError) throw error;
      // The selected model could not do it (or answered with something that is not a quest list).
    }
    try {
      return parseQuestDrafts(await runners.helper(prompt));
    } catch (error) {
      if (error instanceof QuestError) throw error;
      throw new QuestError('The Quest Forge could not separate that dump. Nothing was added. Try again in a moment.', 502);
    }
  } finally { clearTimeout(timer); controller.abort(); }
}
