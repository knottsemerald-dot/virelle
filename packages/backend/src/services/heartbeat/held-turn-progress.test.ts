/**
 * A turn that is held open says so while it waits.
 *
 * One command can run for ten minutes and ping the activity mirror once, at
 * the start. This lane knew to hold the turn open for it, but told nobody, so
 * agent.ts (which aborts a turn after five minutes without an event) cut it
 * off mid-command: the owner got half a reply, and the rest later on its own.
 */
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { AgentRuntimeEvent } from '../runtimes/types.js';

process.env.HEARTBEAT_REPLY_TIMEOUT = '1';
process.env.HEARTBEAT_WATCHDOG_WORKING_TIMEOUT = '3';
process.env.HEARTBEAT_PROGRESS_INTERVAL = '0.5';
process.env.CLAUDE_CLI_HEARTBEAT_ENABLED = 'true';
const { InteractiveCliRuntime, __resetLaneStateForTests } = await import('./runtime.js');
const { __setHeartbeatSessionForTests, shutdownAllHeartbeats } = await import('./supervisor.js');

interface InboxLine { turn: string }
const ROOT = join(tmpdir(), `hb-held-test-${process.pid}`);

class Session {
  status = 'running' as const;
  lastError = '';
  dir: string;
  imagesDir: string;
  missedInboundPath: string;
  orphanedRepliesPath = '';
  onIncident: ((text: string) => void) | null = null;
  turnActive = false;
  turnStartedAt = 0;
  turnThreadId: string | null = null;
  currentSessionId: string | null = null;
  resumedLaunch = false;
  lines: string[] = [];
  inbox: InboxLine[] = [];
  restartCalls = 0;
  /** Reads of the generation. The runtime captures it once before the loop, so
   *  flipping from the second read on is a room replaced the instant polling
   *  began — deterministic, no timers. */
  reads = 0;
  replaced = false;
  constructor(name: string) {
    this.dir = join(ROOT, name);
    mkdirSync(join(this.dir, 'io'), { recursive: true });
    this.imagesDir = join(this.dir, 'io', 'images');
    this.missedInboundPath = join(this.dir, 'io', 'missed-inbound.jsonl');
  }
  get launchGeneration(): number {
    this.reads++;
    return this.replaced && this.reads > 1 ? 2 : 1;
  }
  ensure() { return false; }
  async waitForRelaunch() { return true; }
  sideNotesSize() { return 0; }
  sideNotesReadMark() { return ''; }
  readSideNotesFrom() { return { notes: [], newOffset: 0 }; }
  consumeFreshFlag() { const f = this.freshArmed; this.freshArmed = false; return f; }
  outboxSize() { return this.lines.length; }
  activitySize() { return 0; }
  /** Activity mirror: one `pre` line, and no `post`, is a command still running. */
  activity: string[] = [];
  readActivityFrom(offset: number) { return { lines: this.activity.slice(offset), newOffset: this.activity.length }; }
  busy = false;
  busyMtime() { return this.busy ? Date.now() : 0; }
  clearBusy() {}
  requestRestart() { this.restartCalls++; }
  stop() {}
  /** A running room's hook reads a line as soon as it lands, unless a test
   *  says the room dies before it can. */
  autoRead = true;
  appendInbox(line: InboxLine) {
    this.inbox.push(line);
    this.inboxBytes += JSON.stringify(line).length + 1;
    if (this.autoRead && this.status === 'running') this.offset = this.inboxBytes;
  }
  /** The inbox the hook reads: its size, and how far a room has read it. */
  inboxBytes = 0;
  offset = 0;
  aside: { generation: number; from: number; to: number } | null = null;
  freshArmed = false;
  inboxSize() { return this.inboxBytes; }
  inboxOffset() { return this.offset; }
  skippedBacklog() { return this.aside; }
  registerWaitingTurn() {}
  unregisterWaitingTurn() {}
  readOutboxFrom(offset: number) { return { lines: this.lines.slice(offset), newOffset: this.lines.length }; }
}

after(() => {
  __resetLaneStateForTests();
  shutdownAllHeartbeats();
  rmSync(ROOT, { recursive: true, force: true });
});

function turnInput(key: string) {
  return {
    thread: { id: `thread-${key}` },
    tier: 'primary',
    modelRef: { provider: 'claude-cli', model: 'claude-test' },
    platform: 'internal',
    isAutonomous: true,
    orientation: '[full manual] TOOL DOCS AND SKILLS',
    orientationLean: '[lean] live state only',
    systemPrompt: '',
    messages: [
      { role: 'assistant', content: 'earlier reply in this thread', createdAt: '2026-11-11T09:00:00.000Z' },
      { role: 'user', content: 'wake', createdAt: new Date().toISOString() },
    ],
  } as any;
}

type Progress = Extract<AgentRuntimeEvent, { type: 'tool_progress' }>;

async function collect(key: string, session: Session) {
  __setHeartbeatSessionForTests(key, session as any);
  const runtime = new InteractiveCliRuntime({ sessionKey: key });
  const started = Date.now();
  const ticks: Progress[] = [];
  for await (const event of runtime.runTurn(turnInput(key))) {
    if (event.type === 'tool_progress') ticks.push(event);
  }
  return { ticks, took: Date.now() - started };
}

test('a long command keeps reporting while it runs, and still cannot hold a turn for ever', async () => {
  const session = new Session('long-command');
  session.activity = [JSON.stringify({ phase: 'pre', tool: 'Bash', id: 'cmd-1', detail: 'npm test' })];
  const { ticks, took } = await collect('long-command', session);
  assert.ok(ticks.length >= 3, `expected several ticks, got ${ticks.length}`);
  assert.ok(ticks.every((t) => t.toolId === 'cmd-1' && t.toolName === 'Bash'));
  assert.ok(ticks[ticks.length - 1].elapsedSeconds >= 1);
  assert.ok(took < 8000, `the cap must still end it (took ${took} ms)`);
});

test('declared background work (io/.busy) reports too', async () => {
  const session = new Session('declared-busy');
  session.busy = true;
  const { ticks } = await collect('declared-busy', session);
  assert.ok(ticks.length >= 3, `expected several ticks, got ${ticks.length}`);
});

test('a room that is doing nothing sends no progress, so a hung turn is still caught', async () => {
  const { ticks } = await collect('idle-room', new Session('idle-room'));
  assert.equal(ticks.length, 0);
});

test('a command that has reported back stops ticking', async () => {
  const session = new Session('finished-command');
  session.activity = [
    JSON.stringify({ phase: 'pre', tool: 'Bash', id: 'cmd-2' }),
    JSON.stringify({ phase: 'post', tool: 'Bash', id: 'cmd-2', output: 'done' }),
  ];
  const { ticks } = await collect('finished-command', session);
  assert.equal(ticks.length, 0);
});
