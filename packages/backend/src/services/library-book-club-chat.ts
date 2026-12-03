import crypto from 'crypto';
import { getConfig, setConfig } from './db/config.js';
import { createMessage } from './db/messages.js';
import { listCompanions } from './db/rooms.js';
import { createThread, getThread, requireThreadRoster } from './db/threads.js';
import { LOCAL_COMPANION_ID } from './agent.js';

const CONFIG_KEY = 'library.bookclub.chat_thread_id';

/** One permanent, ordinary companion conversation housed by the Observatory. */
export function ensureBookClubChatThread(): string {
  const saved = getConfig(CONFIG_KEY);
  if (saved && getThread(saved)) return saved;
  const id = crypto.randomUUID();
  const at = new Date().toISOString();
  createThread({
    id, name: 'Book Club', type: 'named', createdAt: at, sessionType: 'v2',
    companionIds: requireThreadRoster(listCompanions().filter((c) => c.brain === LOCAL_COMPANION_ID).map((c) => c.id)),
  });
  // Book Club lives in the ordinary Messages list: it is now an
  // ordinary chat in the Messages list, so it is no longer archived on creation.
  setConfig(CONFIG_KEY, id);
  createMessage({
    id: crypto.randomUUID(), threadId: id, role: 'system', platform: 'api', createdAt: at,
    content: 'The Reading Observatory Book Club opened — one ongoing conversation for every book.',
    metadata: { room: 'book-club' },
  });
  return id;
}

export function isBookClubChatThread(threadId: string): boolean {
  return getConfig(CONFIG_KEY) === threadId;
}

export const BOOK_CLUB_CHAT_CONTEXT = `[BOOK CLUB — READING OBSERVATORY]
This is the permanent Book Club conversation inside the Reading Observatory. Talk normally as yourselves: banter, reactions, theories, recommendations and arguments are welcome. There are no pitch/vote rounds or mandatory discussion format. Use Library or Book Bridge tools when relevant. Never reveal, imply or guess anything beyond Owner's server-enforced reading window.`;
