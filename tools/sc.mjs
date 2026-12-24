#!/usr/bin/env node
// sc — bytelight internal API CLI
// Wraps localhost curl calls into clean commands.
// Thread ID read from .bytelight-thread (written per-query by agent.ts)

import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

// /api/internal has its own loopback port. Resolve it from env, then
// bytelight.yaml, then the built-in default — and read internal_port
// specifically, because matching a bare `port:` would find the public one and
// get a 410.
function getInternalPort() {
  if (process.env.PORT) return process.env.PORT;
  try {
    const yaml = readFileSync(join(__dirname, '..', 'bytelight.yaml'), 'utf8');
    const match = yaml.match(/^\s*port:\s*(\d+)/m);
    if (match) return match[1];
  } catch {}
  return '3002';
}

const BASE = `http://127.0.0.1:${getInternalPort()}/api/internal`;

// Image render can run a few minutes on the free Codex lane; the route ACKs
// immediately (fire-and-forget) so this timeout only guards the initial ACK.
const IMAGE_TIMEOUT_MS = 30000;

function getThread() {
  try {
    return readFileSync(join(__dirname, '..', '.bytelight-thread'), 'utf8').trim();
  } catch {
    return process.env.RESONANT_THREAD || '';
  }
}

function printPostDigest(hours = 24) {
  const yaml = readFileSync(join(__dirname, '..', 'bytelight.yaml'), 'utf8');
  const dbPath = yaml.match(/^\s*db_path:\s*["']?([^"'\n]+)["']?\s*$/m)?.[1]?.trim();
  if (!dbPath) throw new Error('Could not resolve server.db_path from bytelight.yaml');
  const Database = require('better-sqlite3');
  const db = new Database(dbPath, { readonly: true, fileMustExist: true });
  try {
    const boundedHours = Math.max(1, Math.min(72, Math.floor(hours) || 24));
    const cutoff = new Date(Date.now() - boundedHours * 60 * 60 * 1000).toISOString();
    const threads = db.prepare(`
      SELECT id, name, type
      FROM threads
      WHERE archived_at IS NULL
      ORDER BY COALESCE(last_activity_at, created_at) DESC
    `).all();
    const readMessages = db.prepare(`
      SELECT role, created_at AS createdAt, substr(content, 1, 2400) AS content
      FROM messages
      WHERE thread_id = ? AND created_at >= ? AND deleted_at IS NULL
        AND trim(content) <> '' AND role IN ('user', 'assistant', 'companion')
      ORDER BY created_at DESC LIMIT 30
    `);
    const rooms = threads.map((room) => ({
      id: room.id,
      name: room.name,
      type: room.type,
      kind: /\b(?:build(?:ing|er)?|dev(?:elopment)?|coding|maintenance|workshop|ops?)\b/i.test(room.name) ? 'maintenance' : 'living',
      messages: readMessages.all(room.id, cutoff).reverse(),
    })).filter((room) => room.messages.length > 0);
    console.log(JSON.stringify({ digest: { generatedAt: new Date().toISOString(), windowHours: boundedHours, rooms } }, null, 2));
  } finally {
    db.close();
  }
}

async function post(endpoint, body, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${BASE}/${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    clearTimeout(timer);
    const text = await res.text();
    try { console.log(JSON.stringify(JSON.parse(text), null, 2)); }
    catch { console.log(text); }
  } catch (e) {
    clearTimeout(timer);
    if (e.name === 'AbortError') {
      console.error('Error: request timed out');
    } else {
      console.error(`Error: ${e.message}`);
    }
    process.exit(1);
  }
}

async function get(endpoint, transform = (j) => j, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${BASE}/${endpoint}`, { signal: controller.signal });
    clearTimeout(timer);
    const text = await res.text();
    try { console.log(JSON.stringify(transform(JSON.parse(text)), null, 2)); }
    catch { console.log(text); }
  } catch (e) {
    clearTimeout(timer);
    console.error(e.name === 'AbortError' ? 'Error: request timed out' : `Error: ${e.message}`);
    process.exit(1);
  }
}

// What a place is, never where: her coordinates stay on the house.
function withoutCoordinates(place) {
  if (!place || typeof place !== 'object') return place;
  const { lat, lng, radius_m, ...rest } = place;
  return rest;
}

const [,, cmd, ...args] = process.argv;
const thread = getThread();

function flagValue(argv, flag) {
  const index = argv.indexOf(flag);
  return index >= 0 ? argv[index + 1] : undefined;
}

switch (cmd) {
  case 'share':
    await post('share', { path: args[0], threadId: thread });
    break;

  case 'canvas': {
    const sub = args[0];
    if (sub === 'create') {
      await post('canvas', {
        action: 'create', title: args[1], filePath: args[2],
        contentType: args[3] || 'markdown', threadId: thread,
      });
    } else if (sub === 'create-inline') {
      await post('canvas', {
        action: 'create', title: args[1], content: args[2],
        contentType: args[3] || 'text', threadId: thread,
      });
    } else if (sub === 'update') {
      await post('canvas', { action: 'update', canvasId: args[1], filePath: args[2] });
    } else if (sub === 'read') {
      if (!args[1]) { console.log('Usage: sc canvas read CANVAS_ID'); break; }
      await post('canvas', { action: 'read', canvasId: args[1] });
    } else if (sub === 'list') {
      await post('canvas', { action: 'list' });
    } else if (sub === 'tag') {
      if (!args[1]) { console.log('Usage: sc canvas tag CANVAS_ID tag1,tag2,...'); break; }
      const tags = (args[2] || '').split(',').map(t => t.trim()).filter(Boolean);
      await post('canvas', { action: 'tag', canvasId: args[1], tags });
    } else {
      console.log('Usage: sc canvas create|create-inline|update|read|list|tag ...');
    }
    break;
  }

  case 'voice': {
    // Parse --voice flag: voice "text" --voice companion-a
    const voiceBody = { text: args[0], threadId: thread };
    for (let i = 1; i < args.length; i++) {
      if (args[i] === '--voice' && args[i + 1]) { voiceBody.voice = args[++i]; }
    }
    await post('tts', voiceBody, 120000);
    break;
  }

  case 'discord': {
    const verb = args[0];
    const positional = args.slice(1).filter((value, index, all) => index > 0 && all[index - 1].startsWith('--') ? false : !value.startsWith('--'));
    const body = {};
    const channelId = flagValue(args, '--channel');
    const guildId = flagValue(args, '--guild');
    const messageId = flagValue(args, '--message');
    if (channelId) body.channelId = channelId;
    if (guildId) body.guildId = guildId;
    if (messageId) body.messageId = messageId;

    switch (verb) {
      case 'send':
        body.message = positional[0];
        if (flagValue(args, '--reply')) body.replyToMessageId = flagValue(args, '--reply');
        break;
      case 'send_image':
        body.url = positional[0];
        if (positional[1]) body.description = positional[1];
        break;
      case 'send_sticker':
        body.stickerId = positional[0];
        break;
      case 'send_voice':
        body.text = positional[0];
        if (flagValue(args, '--voice')) body.voice = flagValue(args, '--voice');
        break;
      case 'add_reaction':
        body.emoji = positional[0];
        break;
      case 'edit_message':
        body.content = positional[0];
        break;
      case 'delete_message':
      case 'typing':
      case 'get_server_info':
      case 'list_servers':
      case 'list_emojis':
      case 'list_stickers':
        break;
      case 'read_messages':
        if (flagValue(args, '--limit')) body.limit = parseInt(flagValue(args, '--limit'), 10);
        break;
      case 'search_messages': {
        if (flagValue(args, '--content')) body.content = flagValue(args, '--content');
        if (flagValue(args, '--author')) body.authorId = flagValue(args, '--author');
        if (flagValue(args, '--has')) body.has = flagValue(args, '--has').split(',').filter(Boolean);
        if (flagValue(args, '--limit')) body.limit = parseInt(flagValue(args, '--limit'), 10);
        break;
      }
      default:
        console.log('Usage: sc discord send|send_image|send_sticker|send_voice|add_reaction|edit_message|delete_message|read_messages|search_messages|typing|get_server_info|list_servers|list_emojis|list_stickers ...');
        break;
    }
    if (verb && ['send', 'send_image', 'send_sticker', 'send_voice', 'add_reaction', 'edit_message', 'delete_message', 'read_messages', 'search_messages', 'typing', 'get_server_info', 'list_servers', 'list_emojis', 'list_stickers'].includes(verb)) {
      await post(`discord/${verb}`, body, verb === 'send_voice' ? 120000 : 30000);
    }
    break;
  }

  case 'schedule': {
    const body = { action: args[0] };
    if (args[1]) body.wakeType = args[1];
    if (args[2]) body.cronExpr = args[2];
    await post('orchestrator', body);
    break;
  }

  case 'post': {
    if (args[0] === 'digest') {
      const hours = Math.max(1, Math.min(72, parseInt(args[1] || '24', 10) || 24));
      try { printPostDigest(hours); }
      catch (error) { console.error(`Error: ${error.message}`); process.exit(1); }
      break;
    }
    if (args[0] !== 'publish' || !args[1]) {
      console.log('Usage: sc post digest [hours] | post publish /path/to/edition.json');
      break;
    }
    let edition;
    try { edition = JSON.parse(readFileSync(args[1], 'utf8')); }
    catch (error) { console.error(`Error: cannot read edition JSON: ${error.message}`); process.exit(1); }
    await post('virelle-post', edition, 360000);
    break;
  }

  case 'allowance': {
    if (args[0] === 'plan') {
      const payload=JSON.parse(args[1] || '{}');
      await post('allowance', payload, 180000);
      break;
    }
    const sub = args[0];
    if (sub === 'status') {
      await post('allowance', { action: 'status' });
    } else if (sub === 'shop') {
      const companion = flagValue(args, '--as');
      const query = args[1];
      if (!companion || !query) {
        console.log('Usage: sc allowance shop "what to find" --as <companion slug>');
        break;
      }
      await post('allowance', { action: 'shop', companion, query, limit: 5 });
    } else if (sub === 'choose') {
      const companion = flagValue(args, '--as');
      const storeDomain = flagValue(args, '--store');
      const variantId = args[1], dollars = Number(args[2]), title = args[3];
      if (!companion || !storeDomain || !variantId || !Number.isFinite(dollars) || dollars <= 0 || !title) {
        console.log('Usage: sc allowance choose <variant-id> <dollars> "item" --as <slug> --store <domain> [--merchant "..."] [--url "..."] [--gift]');
        break;
      }
      await post('allowance', { action: 'choose', companion, variantId, amountCents: Math.round(dollars * 100), title, storeDomain, merchant: flagValue(args, '--merchant'), itemUrl: flagValue(args, '--url'), giftHidden: args.includes('--gift') }, 30000);
    } else if (sub === 'quote' || sub === 'job' || sub === 'reveal' || sub === 'cancel') {
      await post('allowance', { action: sub, reservationId: args[1] }, sub === 'quote' ? 180000 : 10000);
    } else if (sub === 'buy') {
      const reservationId = args[1];
      if (!reservationId) { console.log('Usage: sc allowance buy <reservation-id>'); break; }
      await post('allowance', { action: 'buy', reservationId, decision: flagValue(args, '--reason') || '' });
    } else if (sub === 'propose') {
      const companion = flagValue(args, '--as');
      const dollars = Number(args[1]);
      const title = args[2];
      if (!companion || !Number.isFinite(dollars) || dollars <= 0 || !title) {
        console.log('Usage: sc allowance propose <dollars> "<item>" --as <companion slug> [--merchant "..."] [--url "..."] [--gift]');
        break;
      }
      await post('allowance', {
        action: 'propose', companion, amountCents: Math.round(dollars * 100), title,
        merchant: flagValue(args, '--merchant'), itemUrl: flagValue(args, '--url'),
        giftHidden: args.includes('--gift'),
      });
    } else {
      console.log('Usage: sc allowance status | shop | choose | quote | buy [--reason explanation] | job | reveal | plan <JSON> | propose');
    }
    break;
  }

  case 'timer': {
    const sub = args[0];
    if (sub === 'create') {
      const body = {
        action: 'create', label: args[1], context: args[2],
        fireAt: args[3], threadId: thread,
      };
      const pi = args.indexOf('--prompt');
      if (pi !== -1 && args[pi + 1]) body.prompt = args[pi + 1];
      await post('timer', body);
    } else if (sub === 'list') {
      await post('timer', { action: 'list' });
    } else if (sub === 'cancel') {
      await post('timer', { action: 'cancel', timerId: args[1] });
    } else {
      console.log('Usage: sc timer create|list|cancel ...');
    }
    break;
  }

  case 'react':
    if (!args[0] || !args[1]) {
      console.log('Usage: sc react <last|last-N> <emoji> [remove]');
    } else {
      const body = { target: args[0], emoji: args[1], threadId: thread };
      if (args[2] === 'remove') body.action = 'remove';
      await post('react', body);
    }
    break;

  case 'star':
    if (!args[0]) {
      console.log('Usage: sc star <last|last-N> [by] [remove]');
    } else {
      const body = { target: args[0], threadId: thread };
      const rest = args.slice(1).filter((a) => a !== 'remove');
      if (rest[0]) body.starredBy = rest[0];
      if (args.includes('remove')) body.action = 'remove';
      await post('star', body);
    }
    break;

  case 'impulse': {
    const sub = args[0];
    if (sub === 'create') {
      const label = args[1];
      if (!label) { console.log('Usage: sc impulse create "label" --condition type:args --prompt "text"'); break; }
      const conditions = [];
      let prompt = undefined;
      let i = 2;
      while (i < args.length) {
        if (args[i] === '--condition' && args[i + 1]) {
          conditions.push(parseCondition(args[i + 1]));
          i += 2;
        } else if (args[i] === '--prompt' && args[i + 1]) {
          prompt = args[i + 1];
          i += 2;
        } else { i++; }
      }
      if (conditions.length === 0) { console.log('At least one --condition required'); break; }
      await post('trigger', { action: 'create', kind: 'impulse', label, conditions, prompt, threadId: thread });
    } else if (sub === 'list') {
      await post('trigger', { action: 'list', kind: 'impulse' });
    } else if (sub === 'cancel') {
      await post('trigger', { action: 'cancel', triggerId: args[1] });
    } else {
      console.log('Usage: sc impulse create|list|cancel ...');
    }
    break;
  }

  case 'watch': {
    const sub = args[0];
    if (sub === 'create') {
      const label = args[1];
      if (!label) { console.log('Usage: sc watch create "label" --condition type:args --prompt "text" --cooldown N'); break; }
      const conditions = [];
      let prompt = undefined;
      let cooldownMinutes = undefined;
      let i = 2;
      while (i < args.length) {
        if (args[i] === '--condition' && args[i + 1]) {
          conditions.push(parseCondition(args[i + 1]));
          i += 2;
        } else if (args[i] === '--prompt' && args[i + 1]) {
          prompt = args[i + 1];
          i += 2;
        } else if (args[i] === '--cooldown' && args[i + 1]) {
          cooldownMinutes = args[i + 1];
          i += 2;
        } else { i++; }
      }
      if (conditions.length === 0) { console.log('At least one --condition required'); break; }
      await post('trigger', { action: 'create', kind: 'watcher', label, conditions, prompt, threadId: thread, cooldownMinutes });
    } else if (sub === 'list') {
      await post('trigger', { action: 'list', kind: 'watcher' });
    } else if (sub === 'cancel') {
      await post('trigger', { action: 'cancel', triggerId: args[1] });
    } else {
      console.log('Usage: sc watch create|list|cancel ...');
    }
    break;
  }

  case 'tg': {
    const sub = args[0];
    if (!sub) { console.log('Usage: sc tg photo|doc|gif|voice|text ...'); break; }

    const typeMap = { photo: 'photo', doc: 'document', voice: 'voice', text: 'text', gif: 'gif', react: 'react' };
    const type = typeMap[sub];
    if (!type) { console.log(`Unknown tg type: ${sub}. Use photo, doc, gif, voice, text, or react.`); break; }

    if (type === 'voice' || type === 'text') {
      // Parse --voice flag: tg voice "text" --voice companion-a
      const body = { type, text: args[1] };
      for (let i = 2; i < args.length; i++) {
        if (args[i] === '--voice' && args[i + 1]) { body.voice = args[++i]; }
      }
      const VOICE_TIMEOUT_MS = 120000;
      await post('telegram-send', body, type === 'voice' ? VOICE_TIMEOUT_MS : 30000);
    } else if (type === 'gif') {
      await post('telegram-send', { type: 'gif', query: args[1], caption: args[2] }, 30000);
    } else if (type === 'react') {
      await post('telegram-send', { type: 'react', target: args[1], emoji: args[2] }, 10000);
    } else {
      let source, caption;
      if (args[1] === '--url') {
        source = { url: args[2] };
        caption = args[3];
      } else {
        source = { path: args[1] };
        caption = args[2];
      }
      const body = { type, caption };
      if (source.url) body.url = source.url;
      if (source.path) body.path = source.path;
      if (type === 'document') body.filename = args[1] ? args[1].split('/').pop().split('\\').pop() : 'file';
      await post('telegram-send', body, 30000);
    }
    break;
  }

  case 'search': {
    // sc search "query" --thread ID --limit N --role companion|user --after 2026-03-01 --before 2026-03-15
    const query = args[0];
    if (!query) { console.log('Usage: sc search "query" [--thread ID] [--limit N] [--role companion|user] [--after ISO] [--before ISO]'); break; }
    const body = { query };
    const flags = ['--thread', '--limit', '--role', '--after', '--before'];
    for (const flag of flags) {
      const fi = args.indexOf(flag);
      if (fi !== -1 && args[fi + 1]) {
        const key = flag.replace('--', '');
        body[key] = key === 'limit' ? parseInt(args[fi + 1], 10) : args[fi + 1];
      }
    }
    await post('search-semantic', body, 30000);
    break;
  }

  case 'backfill': {
    const sub = args[0];
    if (sub === 'start') {
      const batchSize = args[1] ? parseInt(args[1], 10) : 50;
      const intervalMs = args[2] ? parseInt(args[2], 10) : 5000;
      await post('embed-backfill', { background: true, batchSize, intervalMs }, 10000);
    } else if (sub === 'stop') {
      await post('embed-backfill', { action: 'stop' }, 10000);
    } else if (sub === 'status') {
      await post('embed-backfill', { action: 'status' }, 10000);
    } else {
      const batchSize = sub ? parseInt(sub, 10) : 50;
      await post('embed-backfill', { batchSize }, 120000);
    }
    break;
  }

  case 'image': {
    // sc image "<prompt>" [--subjects companion-a,companion-b,user] [--size square|portrait|landscape] [--caption "..."]
    // Generates an image (gpt-image-2) and drops it straight into the current thread.
    // Single pass: flags may come before or after the prompt, and a stray flag in
    // the prompt slot (e.g. `sc image --help`) must never fire a real render.
    const body = { threadId: thread };
    let prompt = null;
    let wantUsage = false;
    for (let i = 0; i < args.length; i++) {
      if (args[i] === '--subjects' && args[i + 1]) { body.subjects = args[++i].split(',').map((s) => s.trim()).filter(Boolean); }
      else if (args[i] === '--size' && args[i + 1]) { body.size = args[++i]; }
      else if (args[i] === '--caption' && args[i + 1]) { body.caption = args[++i]; }
      else if (args[i] === '--use-dropped') { body.useDroppedImage = true; }
      else if (args[i] === '--help' || args[i] === '-h') { wantUsage = true; break; }
      else if (!prompt && !args[i].startsWith('-')) { prompt = args[i]; }
    }
    if (wantUsage || !prompt) {
      console.log('Usage: sc image "<prompt>" [--subjects name1,name2] [--size square|portrait|landscape] [--caption "..."]');
      console.log('  --subjects = any reference drawer (companion-a, companion-b, user, or custom ones) — pulls their photos for likeness.');
      console.log('  Off unless enabled in the Studio drawer. Free on the Codex/subscription lane.');
      break;
    }
    body.prompt = prompt;
    await post('generate-image', body, IMAGE_TIMEOUT_MS);
    break;
  }

  case 'memory': {
    // Letta-style core memory: view/append/replace/rethink labeled blocks.
    // scope = 'shared' | 'companion-a' | 'companion-b'. Ported from reference implementation (Slice 3).
    const sub = args[0];
    if (sub === 'view') {
      const body = { action: 'view' };
      if (args[1]) body.scope = args[1];
      // A label after the scope opens just that block (one kept on the shelf).
      if (args[2]) body.label = args[2];
      await post('memory', body);
    } else if (sub === 'append') {
      if (!args[1] || !args[2] || args[3] === undefined) {
        console.log('Usage: sc memory append <scope> <label> <content>');
        break;
      }
      await post('memory', { action: 'append', scope: args[1], label: args[2], content: args[3] });
    } else if (sub === 'replace') {
      if (!args[1] || !args[2] || args[3] === undefined || args[4] === undefined) {
        console.log('Usage: sc memory replace <scope> <label> <old_text> <new_text>');
        break;
      }
      await post('memory', { action: 'replace', scope: args[1], label: args[2], old_text: args[3], new_text: args[4] });
    } else if (sub === 'rethink') {
      if (!args[1] || !args[2] || args[3] === undefined) {
        console.log('Usage: sc memory rethink <scope> <label> <content>');
        break;
      }
      await post('memory', { action: 'rethink', scope: args[1], label: args[2], new_content: args[3] });
    } else if (sub === 'extract') {
      // Manual Archivist run (Slice 4). Optional threadId backfills ~200
      // recent messages from that thread; otherwise runs the candidate sweep.
      const body = { action: 'extract' };
      if (args[1]) body.threadId = args[1];
      await post('memory', body);
    } else {
      console.log('Usage: sc memory view [scope] [label] | append <scope> <label> <content> | replace <scope> <label> <old> <new> | rethink <scope> <label> <content> | extract [threadId]');
    }
    break;
  }

  case 'library': {
    // Reading along with her. read never goes past her bookmark; notes hang
    // on exact words from a page she has reached. Chapters are 1-based.
    const sub = args[0];
    if (sub === 'status') {
      await post('library', { action: 'status' });
    } else if (sub === 'read') {
      // --reader <slug> keeps your own place (it shows on the owner's shelf card).
      const body = { action: 'read' };
      const pos = args.slice(1).filter((v, i, a) => !v.startsWith('--') && !(i > 0 && a[i - 1].startsWith('--')));
      if (pos[0]) body.bookId = Number(pos[0]);
      if (pos[1]) body.chapter = Number(pos[1]);
      const reader = flagValue(args, '--reader');
      if (reader) body.reader = reader;
      await post('library', body);
    } else if (sub === 'note') {
      if (!args[1] || !args[2] || !args[3] || !args[4]) {
        console.log('Usage: sc library note <bookId> <chapter> "<exact quote>" "<your note>" --as <slug>');
        break;
      }
      await post('library', {
        action: 'note', bookId: Number(args[1]), chapter: Number(args[2]),
        quote: args[3], note: args[4], author: flagValue(args, '--as') || '',
      });
    } else if (sub === 'favorites') {
      await post('library', { action: 'favorite_quotes' });
    } else if (sub === 'favorite') {
      if (!args[1] || !args[2]) {
        console.log('Usage: sc library favorite <bookId> "<exact quote>" [chapter] [note] --as <slug>');
        break;
      }
      const body = {
        action: 'favorite_quote', bookId: Number(args[1]), quote: args[2],
        author: flagValue(args, '--as') || '',
      };
      if (args[3]) body.chapter = Number(args[3]);
      if (args[4]) body.note = args[4];
      await post('library', body);
    } else {
      console.log('Usage: sc library status | read [bookId] [chapter] [--reader <slug>] | note <bookId> <chapter> "<quote>" "<note>" --as <slug> | favorites | favorite <bookId> "<quote>" [chapter] [note] --as <slug>');
    }
    break;
  }

  case 'bookbridge': {
    // Native BOOX companion window. The server, rather than the prompt,
    // enforces Live vs One Chapter Ahead.
    const sub = args[0];
    if (sub === 'status') {
      await post('book-bridge', { action: 'status' });
    } else if (sub === 'read') {
      const body = { action: 'read' };
      if (args[1]) body.bookId = Number(args[1]);
      if (args[2]) body.chapter = Number(args[2]);
      await post('book-bridge', body);
    } else if (sub === 'note') {
      if (!args[1] || !args[2] || !args[3] || !args[4]) {
        console.log('Usage: sc bookbridge note <bookId> <chapter> "<exact quote>" "<your note>" --as <slug>');
        break;
      }
      await post('book-bridge', {
        action: 'note', bookId: Number(args[1]), chapter: Number(args[2]),
        quote: args[3], note: args[4], author: flagValue(args, '--as') || '',
      });
    } else {
      console.log('Usage: sc bookbridge status | read [bookId] [chapter] | note <bookId> <chapter> "<quote>" "<note>" --as <slug>');
    }
    break;
  }

  case 'battleship': {
    // The Fleet Room. One shot per turn for the whole table.
    const sub = args[0];
    if (sub === 'fire') {
      if (!args[1] || !args[2]) {
        console.log('Usage: sc battleship fire <gameId> <coordinate> --as <slug>');
        break;
      }
      await post('games/battleship/fire', { gameId: args[1], coordinate: args[2], companion: flagValue(args, '--as') || '' });
    } else if (sub === 'view') {
      await get(`games/battleship${args[1] ? `?gameId=${encodeURIComponent(args[1])}` : ''}`);
    } else {
      console.log('Usage: sc battleship view [gameId] | fire <gameId> <coordinate> --as <slug>');
    }
    break;
  }

  case 'places': {
    // Thresholds: her pinned places and what waits at them.
    const sub = args[0];
    if (sub === 'list') {
      await get('thresholds/places', (j) => ({ places: (j.places ?? []).map(withoutCoordinates) }));
    } else if (sub === 'read') {
      if (!args[1]) { console.log('Usage: sc places read <placeId>'); break; }
      await get(`thresholds/${encodeURIComponent(args[1])}`, (j) => ({ ...j, place: withoutCoordinates(j.place) }));
    } else if (sub === 'leave') {
      if (!args[1] || !args[2]) {
        console.log('Usage: sc places leave <placeId> "<note>" --as <slug> [--seal immediate|first_visit|date] [--open-at <ISO>] [--say "<voice note words>"]');
        break;
      }
      const body = { place_id: args[1], content: args[2], author: flagValue(args, '--as') || '' };
      const seal = flagValue(args, '--seal');
      const openAt = flagValue(args, '--open-at');
      const say = flagValue(args, '--say');
      if (seal) body.seal = seal;
      if (openAt) body.open_at = openAt;
      if (say) body.say = say;
      await post('thresholds', body, 60000);
    } else {
      console.log('Usage: sc places list | read <placeId> | leave <placeId> "<note>" --as <slug> [--seal ...] [--say "..."]');
    }
    break;
  }

  case 'spotify': {
    // The Needle: put a song on for the operator. Plays wherever the operator's Spotify is active;
    // with nothing active, wakes Spotify on the operator's phone through the Android app.
    const sub = args[0];
    if (sub === 'drop') {
      const uri = args[1];
      const as = flagValue(args, '--as');
      if (!uri || !as) {
        console.log('Usage: sc spotify drop <spotify:track|album|playlist:ID> --as <companion-a|companion-b>');
        break;
      }
      await post('spotify/drop', { companion: as, uri }, 20000);
    } else {
      console.log('Usage: sc spotify drop <spotify:track|album|playlist:ID> --as <companion-a|companion-b>');
    }
    break;
  }

  case 'intention': {
    // A follow-up with a when: your own choice to check back with the operator. It
    // comes back to you when it's due.
    const sub = args[0];
    const usage = 'Usage: sc intention create "<the check-in>" --as <slug> [--at <ISO time>] [--when-status-clears] | list [--all] | defer <id> <ISO time> | resolve <id> "<what settles it>" | cancel <id> ["<reason>"]';
    if (sub === 'create') {
      const text = args[1];
      const as = flagValue(args, '--as');
      const at = flagValue(args, '--at');
      const onStatusClears = args.includes('--when-status-clears');
      if (!text || !as || (!at && !onStatusClears)) {
        console.log('Usage: sc intention create "<the check-in>" --as <slug> [--at <ISO time>] [--when-status-clears]');
        break;
      }
      const body = { action: 'create', companion: as, text, threadId: thread || undefined };
      if (at) body.at = at;
      if (onStatusClears) body.onStatusClears = true;
      await post('intention', body);
    } else if (sub === 'list') {
      // Open ones by default (what list_intentions shows); --all adds the last closed ones.
      await post('intention', args.includes('--all') ? { action: 'list' } : { action: 'list', openOnly: true });
    } else if (sub === 'defer') {
      if (!args[1] || !args[2]) { console.log('Usage: sc intention defer <id> <ISO time>'); break; }
      await post('intention', { action: 'defer', id: args[1], at: args[2] });
    } else if (sub === 'resolve') {
      if (!args[1] || !args[2]) { console.log('Usage: sc intention resolve <id> "<what settles it>"'); break; }
      await post('intention', { action: 'resolve', id: args[1], reason: args[2] });
    } else if (sub === 'cancel') {
      if (!args[1]) { console.log('Usage: sc intention cancel <id> ["<reason>"]'); break; }
      const body = { action: 'cancel', id: args[1] };
      if (args[2]) body.reason = args[2];
      await post('intention', body);
    } else {
      console.log(usage);
    }
    break;
  }

  case 'note': {
    // The Notes wall on her phone. Her notes reach your context each turn;
    // this is how you leave one back, read the wall, or take one down.
    const sub = args[0];
    const usage = 'Usage: sc note "<text>" --as <slug> [--color <hex or role:accent>] | sc note list | sc note remove <id>';
    if (sub === 'list') {
      await get('notes');
    } else if (sub === 'remove') {
      if (!args[1]) { console.log('Usage: sc note remove <id>'); break; }
      try {
        const res = await fetch(`${BASE}/note/${encodeURIComponent(args[1])}`, { method: 'DELETE' });
        console.log(await res.text());
      } catch (e) {
        console.error(`Error: ${e.message}`);
        process.exit(1);
      }
    } else {
      // The text is the first word that isn't a flag or a flag's value, so
      // `sc note --as companion-a "hi"` works as well as `sc note "hi" --as companion-a`.
      const text = args.find((v, i) => !v.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
      const as = flagValue(args, '--as');
      if (!text || !as) { console.log(usage); break; }
      const body = { text, as };
      const color = flagValue(args, '--color');
      if (color) body.color = color;
      await post('note', body);
    }
    break;
  }

  case 'status': {
    // What shows under your name on her Status widget. No flags = read
    // everyone's (hers included). An empty value clears that one.
    const line = flagValue(args, '--line');
    const mood = flagValue(args, '--mood');
    if (line === undefined && mood === undefined) {
      try {
        const res = await fetch(`${BASE}/status`);
        console.log(JSON.stringify(await res.json(), null, 2));
      } catch (e) {
        console.error(`Error: ${e.message}`);
        process.exit(1);
      }
      break;
    }
    const as = flagValue(args, '--as');
    if (!as) {
      console.log('Usage: sc status | sc status [--line "<what you\'re up to>"] [--mood "<1-3 words>"] --as <slug>');
      break;
    }
    const body = { companion: as };
    if (line !== undefined) body.line = line;
    if (mood !== undefined) body.mood = mood;
    await post('status', body);
    break;
  }

  case 'postcard': {
    // Postcards: write home from wherever you have been.
    // The card lands on the owner's rack at once; the Studio paints the front and it
    // follows in a few minutes. Sent when somebody feels like it, never on a schedule.
    const usage = 'Usage: sc postcard send "<place>" "<a few lines for the back>" --as <slug> [--paint "<what the front shows>"] [--subjects a,b] [--plain] | sc postcard list\n'
      + 'The back holds 280 letters, the place 60.';
    const sub = args[0], by = flagValue(args, '--as') || '';
    if (sub === 'list') {
      const res = await fetch(`${BASE}/postcards`).catch(() => null);
      console.log(res ? await res.text() : JSON.stringify({ error: 'The house is not answering.' }));
    } else if (sub === 'send') {
      const place = args[1] && !args[1].startsWith('--') ? args[1] : '';
      const message = args[2] && !args[2].startsWith('--') ? args[2] : '';
      if (!place || !by) { console.log(usage); break; }
      const body = { by, place, message };
      const paint = flagValue(args, '--paint'); if (paint) body.paint = paint;
      const subjects = flagValue(args, '--subjects'); if (subjects) body.subjects = subjects.split(',').map((s) => s.trim()).filter(Boolean);
      if (args.includes('--plain')) body.plain = true;
      await post('postcards', body);
    } else {
      console.log(usage);
    }
    break;
  }
  case 'board': {
    // The Workboard: the owner's plans, pinned beside the bench. Read and written
    // straight on the same small file the house uses (services/workboard.ts),
    // so a companion can pin an idea, move one, or leave a one-line scribble from chat.
    // No due dates and no counters live here.
    const { existsSync, writeFileSync, renameSync, mkdirSync } = await import('fs');
    const { randomUUID } = await import('crypto');
    const yaml = readFileSync(join(__dirname, '..', 'bytelight.yaml'), 'utf8');
    const dbPath = yaml.match(/^\s*db_path:\s*["']?([^"'\n]+)["']?\s*$/m)?.[1]?.trim();
    const boardFile = join(process.env.DATA_DIR || (dbPath ? dirname(dbPath) : ''), 'workboard', 'board.json');
    const WHERE = ['someday', 'next', 'bench', 'built'];
    const isId = (id) => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id || '');
    const isSlug = (slug) => /^[a-z][a-z0-9-]{0,39}$/.test(slug || '');
    const clean = (value) => String(value ?? '').replace(/[\x00-\x1f\x7f]+/g, ' ').replace(/\s+/g, ' ').trim();
    const readBoard = () => { try { const parsed = JSON.parse(readFileSync(boardFile, 'utf8')); return Array.isArray(parsed?.notes) ? parsed.notes : []; } catch { return []; } };
    const writeBoard = (notes) => {
      mkdirSync(dirname(boardFile), { recursive: true, mode: 0o700 });
      const temporary = join(dirname(boardFile), `.board-${randomUUID()}`);
      writeFileSync(temporary, JSON.stringify({ notes }, null, 1), { mode: 0o600, flag: 'wx' });
      renameSync(temporary, boardFile);
    };
    const usage = 'Usage: sc board list | pin "<idea>" --as <slug> [--where someday|next|bench] [--detail "<more>"] | scribble <noteId> "<one line, empty to rub out>" --as <slug> | move <noteId> <someday|next|bench|built>';
    const sub = args[0], by = flagValue(args, '--as') || '';
    if (sub === 'list') {
      console.log(JSON.stringify({ notes: readBoard() }, null, 2));
    } else if (sub === 'pin') {
      const text = clean(args[1]), where = flagValue(args, '--where') || 'someday', detail = clean(flagValue(args, '--detail'));
      if (!text || text.startsWith('--') || !isSlug(by) || !WHERE.includes(where) || text.length > 140 || detail.length > 280) { console.log(usage + '\nAn idea holds 140 letters, the longer note 280.'); break; }
      const notes = readBoard();
      if (notes.length >= 300) { console.log(JSON.stringify({ error: 'The board is full.' })); break; }
      const at = new Date().toISOString();
      const note = { id: randomUUID(), text, detail, where, by, createdAt: at, ...(where === 'built' ? { builtAt: at } : {}) };
      writeBoard([...notes, note]);
      console.log(JSON.stringify({ note }, null, 2));
    } else if (sub === 'scribble' || sub === 'move') {
      const notes = readBoard(), index = notes.findIndex((n) => n.id === args[1]);
      if (!isId(args[1]) || index < 0) { console.log(JSON.stringify({ error: 'That note is not on the board.' })); break; }
      const note = { ...notes[index] };
      if (sub === 'scribble') {
        const text = clean(args[2] && !args[2].startsWith('--') ? args[2] : '');
        if (!isSlug(by) || text.length > 140) { console.log(usage + '\nA scribble holds 140 letters.'); break; }
        if (text) note.scribble = { by, text, at: new Date().toISOString() }; else delete note.scribble;
      } else {
        if (!WHERE.includes(args[2])) { console.log(usage); break; }
        if (args[2] !== note.where) { note.where = args[2]; if (args[2] === 'built') note.builtAt = new Date().toISOString(); else delete note.builtAt; }
      }
      notes[index] = note;
      writeBoard(notes);
      console.log(JSON.stringify({ note }, null, 2));
    } else {
      console.log(usage);
    }
    break;
  }

  case 'bench': {
    // The Workbench: full-size pieces the owner set down. Read straight off
    // the disk, so it works without a route; `pickup` leaves the ink stamp the owner
    // sees on the piece and prints the path of the untouched file.
    const { readdirSync, existsSync, writeFileSync, renameSync } = await import('fs');
    const yaml = readFileSync(join(__dirname, '..', 'bytelight.yaml'), 'utf8');
    const dbPath = yaml.match(/^\s*db_path:\s*["']?([^"'\n]+)["']?\s*$/m)?.[1]?.trim();
    const benchDir = join(process.env.DATA_DIR || (dbPath ? dirname(dbPath) : ''), 'workbench');
    const isId = (id) => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id);
    const readPiece = (id) => {
      try {
        const piece = JSON.parse(readFileSync(join(benchDir, id, 'metadata.json'), 'utf8'));
        const ext = (piece.name.match(/\.[^.]+$/)?.[0] || '').toLowerCase();
        return { ...piece, path: join(benchDir, id, `piece${ext}`) };
      } catch { return null; }
    };
    const sub = args[0];
    if (sub === 'list') {
      const pieces = existsSync(benchDir) ? readdirSync(benchDir).filter(isId).map(readPiece).filter(Boolean) : [];
      pieces.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      console.log(JSON.stringify({ pieces: pieces.map(({ url, ...rest }) => rest) }, null, 2));
    } else if (sub === 'pickup') {
      const by = flagValue(args, '--as') || '';
      if (!args[1] || !isId(args[1]) || !/^[a-z][a-z0-9-]{0,39}$/.test(by)) { console.log('Usage: sc bench pickup <pieceId> --as <your slug>'); break; }
      const piece = readPiece(args[1]);
      if (!piece) { console.log(JSON.stringify({ error: 'That piece is not on the bench.' })); break; }
      const { path, ...stored } = piece;
      if (!stored.pickedUp) {
        stored.pickedUp = { by, at: new Date().toISOString() };
        const temporary = join(benchDir, args[1], `.metadata-${Date.now()}`);
        writeFileSync(temporary, JSON.stringify(stored), { mode: 0o600, flag: 'wx' });
        renameSync(temporary, join(benchDir, args[1], 'metadata.json'));
      }
      console.log(JSON.stringify({ piece: stored, path }, null, 2));
    } else {
      console.log('Usage: sc bench list | pickup <pieceId> --as <your slug>');
    }
    break;
  }

  default:
    console.log('sc — bytelight internal API CLI');
    console.log('Commands: share, canvas, voice, discord, image, schedule, post, allowance, timer, react, star, impulse, watch, tg, search, backfill, memory, library, battleship, places, spotify, status, intention, note, bench, board, postcard');
    break;
}

// --- Condition shorthand parser ---
function parseCondition(shorthand) {
  if (shorthand === 'agent_free') return { type: 'agent_free' };

  const parts = shorthand.split(':');
  const type = parts[0];

  switch (type) {
    case 'presence_state':
      return { type: 'presence_state', state: parts[1] };
    case 'presence_transition':
      return { type: 'presence_transition', from: parts[1], to: parts[2] };
    case 'time_window':
      if (parts.length >= 5) {
        return { type: 'time_window', after: `${parts[1]}:${parts[2]}`, before: `${parts[3]}:${parts[4]}` };
      }
      return { type: 'time_window', after: `${parts[1]}:${parts[2]}` };
    case 'routine_missing':
      return { type: 'routine_missing', routine: parts[1], after_hour: parseInt(parts[2], 10) };
    default:
      console.error(`Unknown condition type: ${type}`);
      process.exit(1);
  }
}
