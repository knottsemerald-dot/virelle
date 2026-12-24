import './log-timestamps.js';
import { compressedAssets } from './middleware/compressed-assets.js';
import './load-env.js';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import { residents } from './services/residents.js';
import { seedResidentsFromConfig } from './services/resident-seed.js';
import { getLocalBrainId } from './services/local-brain.js';
import express from 'express';
import helmet from 'helmet';
import { createServer } from 'http';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { existsSync, mkdirSync, statSync } from 'fs';
import { loadConfig, getBytelightConfig, PROJECT_ROOT } from './config.js';
import { initDb, deleteExpiredSessions, migrateWebSessionTokens } from './services/db.js';
import { seedDefaultBlocks, ensureCompanionBlocks, ensureHumanBlock } from './services/memory-blocks.js';
import { getSecret, migrateSecrets } from './services/secrets.js';
import { startAllowanceJobs } from './services/allowance-jobs.js';
import { migrateLegacyCredentialStores } from './services/credential-migration.js';
import { initializeBuilderJobs } from './services/builder-jobs.js';
import { loadVectorCache } from './services/vector-cache.js';
import { createWebSocketServer, setVoiceService, setGatewayServices, registry, recoverCutOffTurns } from './services/ws.js';
import { holdTurnLeases } from './services/db/turn-leases.js';
import { startMemoryProfiler } from './services/memory-profiler.js';
import { startMemoryMonitor } from './services/memory-monitor.js';
import { Orchestrator } from './services/orchestrator.js';
import { AgentService } from './services/agent.js';
import { VoiceService } from './services/voice.js';
import { PushService, setPushService } from './services/push.js';
import { DiscordService } from './services/discord/index.js';
import { TelegramService } from './services/telegram/index.js';
import { rateLimiter, securityHeaders } from './middleware/security.js';
import { recordActivity } from './services/activity-ring.js';
import { shutdownAllHeartbeats } from './services/heartbeat/supervisor.js';
import { setHeartbeatPushService } from './services/heartbeat/runtime.js';
import { codexSupervisor } from './services/runtimes/codex-supervisor.js';
import { shutdownEmbeddings } from './services/embeddings.js';
import { refreshSelfKnowledgeIndex } from './services/self-knowledge-index.js';
import { startMemoryRounds, stopMemoryRounds } from './services/memory-rounds.js';
import { startCompactionShelf } from './services/compaction-shelf.js';
import apiRoutes from './routes/api.js';
import mcpBeltRouter, { closeBeltMcpSessions } from './routes/mcp-belt.js';
import { closeMcpJsonClients } from './services/mcp-json-bridge.js';
import clientErrorRoutes from './routes/client-errors.js';
import appShellRoutes from './routes/app.js';
import { requireDirectLocal, directLocalCheck } from './middleware/internal-guard.js';
import { collapseDuplicateSlashes } from './middleware/normalize-path.js';
import { createInternalRoutes } from './routes/internal-routes.js';
import ccMcpRoutes from './routes/cc-mcp.js';
import { isLoopbackBind, allowedHostsFrom, openHouseGuard } from './middleware/open-house.js';
import { csrfProtection } from './middleware/csrf.js';
import { armTheaterMouth, stopTheaterMouth } from './services/theater-mouth.js';
import { verifyMaintenanceStartup } from './services/maintenance-ledger.js';

// Load config FIRST — before any other initialization
const config = loadConfig();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const PORT = config.server.port;
const HOST = config.server.host;
// The internal surface gets its own loopback port. Nothing fronts it, so being
// able to open the socket is what proves a caller is on the box.
const DB_PATH = config.server.db_path;

// Ensure data directory exists
const dataDir = dirname(DB_PATH);
if (!existsSync(dataDir)) {
  mkdirSync(dataDir, { recursive: true });
}

// Ensure files directory exists
const filesDir = join(dataDir, 'files');
if (!existsSync(filesDir)) {
  mkdirSync(filesDir, { recursive: true });
}

// Initialize database
console.log('Initializing database...');
const db = initDb(DB_PATH);
// Preserve compatibility with the existing encrypted credential stores. Native
// chat restoration must never make an older reader consume ciphertext as a key.
initializeBuilderJobs();
migrateSecrets();
migrateLegacyCredentialStores(config);
migrateWebSessionTokens();
deleteExpiredSessions();
// Native vault migration above preserves the existing encryption format.
loadVectorCache();
// Self-knowledge semantic index (Wave 2, Slice 3) — embed any entries added
// while the process was down so manual semantic search is ready. Non-fatal on
// failure; it only backs an on-demand search endpoint, nothing on the hot path.
void refreshSelfKnowledgeIndex();
// Memory integrity rounds (ported from Aerie): daily check-up of the
// self-knowledge index, re-run every 6h, receipts in the memory ledger.
startMemoryRounds();
// The compactions shelf (ported from Aerie): copies each squash out of the
// lanes' transcripts before Claude Code deletes them. First read after boot.
startCompactionShelf();
console.log('Database initialized');

// The companions named at setup (identity.residents in bytelight.yaml) move in
// on the house's own brain. Insert-only: existing rows are never touched.
try {
  const added = seedResidentsFromConfig(db, config.identity.residents, getLocalBrainId());
  if (added) console.log(`Residents: ${added} moved in from bytelight.yaml`);
} catch (err) {
  console.warn('Resident seed skipped:', err instanceof Error ? err.message : err);
}

// Seed core-memory blocks (Slice 3, ported from reference implementation). The 013 migration
// (run inside initDb) creates the table; this fills in the starter blocks so
// the companions have something to see + edit from turn one. Virelle has no
// listCompanions module (single house, two-in-one-brain), so the companion set
// was static; it is now read from the registry. seedDefaultBlocks is seed-if-empty (no-ops once
// any block exists) and ensureCompanionBlocks is per-companion idempotent — so
// both are safe on every boot. user_name comes from config (the operator in the live
// house). Wrapped in try/catch like reference implementation so a seed hiccup never blocks boot.
// Phase 1.3: the residents come from the companions registry, so an empty
// house seeds only the shared blocks and a solo house seeds one persona.
const memoryCompanions = residents().map((r) => ({ slug: r.id, display_name: r.name }));
try {
  seedDefaultBlocks(config.identity.user_name, memoryCompanions);
  ensureCompanionBlocks(memoryCompanions);
  if (ensureHumanBlock(config.identity.user_name)) {
    console.log('[MemoryBlocks] Created the shared "human" block (it was missing)');
  }
} catch (err) {
  console.warn('[MemoryBlocks] Companion seeding skipped:', err instanceof Error ? err.message : err);
}

// Create Express app
const app = express();

// A house with no password answers only this machine's address (see
// middleware/open-house.ts), and refuses to start on one other machines reach.
if (!config.auth.password && !isLoopbackBind(HOST)) {
  console.error(`Refusing to start: server.host is ${HOST} and no password is set, so every route would be open to the network. Set auth.password in bytelight.yaml, or bind to 127.0.0.1.`);
  process.exit(1);
}
app.use(openHouseGuard(() => !!getBytelightConfig().auth.password, allowedHostsFrom(config.cors.origins)));

// Trust proxy headers (Cloudflare tunnel, tailscale serve, nginx) only from a
// proxy on this machine. Reached directly over the network, X-Forwarded-For is
// whatever the caller typed, and the login limiter would count that instead of
// the caller's real address.
app.set('trust proxy', 'loopback');

// Memory-burst tripwire breadcrumb: method + path only (no query strings, no
// bodies) so an RSS spike snapshot can name what the process was serving.
app.use((req, _res, next) => {
  recordActivity('http', `${req.method} ${req.path}`);
  next();
});

// Environment-conditional origins
const IS_DEV = process.env.NODE_ENV !== 'production';
const corsOrigins: string[] = [...config.cors.origins, `http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`];
if (IS_DEV) corsOrigins.push('http://localhost:5173', 'http://localhost:5174');

// open-meteo and nominatim: the phone's Weather app, lock screen and home
// widget call them straight from the page (ported from Aerie, which lists them).
const connectSrc: string[] = ["'self'", "https://api.giphy.com", "https://api.open-meteo.com", "https://nominatim.openstreetmap.org"];
// Derive WebSocket connect sources from CORS origins
for (const origin of config.cors.origins) {
  const wsOrigin = origin.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:');
  connectSrc.push(wsOrigin);
}
if (IS_DEV) connectSrc.push(`ws://localhost:${PORT}`);

// Security middleware
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      connectSrc,
      // 'unsafe-eval': the Artifacts preview frame (srcdoc, so it inherits this
      // policy) runs each artifact's code with new Function, as Aerie allows.
      // One owner behind a password; the code running is her own artifacts.
      // blob:: the voice recorder's silence timer is an AudioWorklet loaded
      // from a blob, so a call still hears her stop talking while the screen
      // is hidden.
      scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", "blob:"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      imgSrc: ["'self'", "data:", "blob:", "https:"],
      mediaSrc: ["'self'", "blob:"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      frameAncestors: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      workerSrc: ["'self'"],
      upgradeInsecureRequests: null,
    }
  },
  crossOriginOpenerPolicy: { policy: 'same-origin' },
  crossOriginResourcePolicy: { policy: 'same-origin' },
}));

app.use(securityHeaders);
app.use(rateLimiter);

// CORS
app.use(cors({
  origin: corsOrigins,
  credentials: true,
}));

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// Collapse duplicate slashes in the request PATH before routing, so a doubled
// slash cannot slip a request past a prefix-mounted gate. See normalize-path.ts.
app.use((req, _res, next) => {
  req.url = collapseDuplicateSlashes(req.url);
  next();
});

// Cross-site requests are refused (Sec-Fetch-Site, Origin as the fallback):
// after body parsing, before any route. See middleware/csrf.ts.
app.use('/api', csrfProtection);

// Vendor assets for artifact viewer — completely public, no CSRF/auth (loaded by iframe)
// Mounted at /vendor (NOT /api/vendor) to avoid auth middleware interference
// (ported from Aerie server.ts). The phone's Artifacts app fetches
// react.production.min.js, react-dom.production.min.js and babel.min.js from
// here and inlines them into its sealed frame. The files are not in the repo:
// drop them into data/vendor/ beside the database. A missing file answers a
// plain 404 (the catch below) instead of falling through to the SPA's
// index.html with a 200 — the phone checks res.ok, and an HTML page inlined
// as a script would fail silently.
const vendorDir = join(dataDir, 'vendor');
mkdirSync(vendorDir, { recursive: true });
const ALLOWED_VENDOR_FILES = ['react.production.min.js', 'react-dom.production.min.js'];
app.use('/vendor', express.static(vendorDir, {
  setHeaders: (res, path) => {
    if (ALLOWED_VENDOR_FILES.some(f => path.endsWith(f))) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    }
  }
}));
app.use('/vendor', (_req, res) => {
  res.status(404).type('text/plain').send('Vendor file not found');
});

// Reports from the phone (its Spotify wake and the like), one bounded line
// each in the error log, tagged [client-error]. Ported from Aerie.
app.use('/api/client-errors', clientErrorRoutes);

// The Android shell's own door: its update check (/version, /download) and
// the crash it posts on the way out (/crash → app/crashes.log beside the
// database). Ported from Aerie.
app.use('/api/app', appShellRoutes);

// Native runtime retains its localhost-only tool surface on the configured app port.
app.use('/api/internal', requireDirectLocal);
app.use('/api', createInternalRoutes());
app.use('/api', apiRoutes);
if (config.command_center.enabled) app.use('/mcp/cc', requireDirectLocal, ccMcpRoutes);

// House tool-belt MCP endpoint. Mount synchronously before listen() so the
// owned Codex app-server can never race route registration during startup.
app.use('/mcp/belt', mcpBeltRouter);

// Serve sticker files
const stickersDir = join(PROJECT_ROOT, 'data', 'stickers');
mkdirSync(stickersDir, { recursive: true });
app.use('/stickers', express.static(stickersDir, { maxAge: '1d', fallthrough: true }));

// Serve custom emoji files (ported from full-sweep)
const emojisDir = join(PROJECT_ROOT, 'data', 'emojis');
mkdirSync(emojisDir, { recursive: true });
app.use('/emojis', express.static(emojisDir, { maxAge: '1d', fallthrough: true }));

// The React phone app is the front door: it is served at the bare address,
// and any page address (/settings, /chat, ...) loads it too; the app opens
// the matching screen itself (launchPathApp in App.tsx).
const phonePaths = [
  join(__dirname, '../../phone/dist'),         // From compiled dist/
  join(__dirname, '../../../packages/phone/dist'), // From src/ via tsx
];
const phoneBuildPath = phonePaths.find(p => existsSync(p));

// Classic (Svelte) is retiring. It lives at /classic, its build base
// (svelte.config.js), and nothing links to it.
const frontendPaths = [
  join(__dirname, '../../frontend/build'),         // From compiled dist/
  join(__dirname, '../../../packages/frontend/build'), // From src/ via tsx
];
const frontendBuildPath = frontendPaths.find(p => existsSync(p));
if (frontendBuildPath) {
  console.log(`Serving classic at /classic from: ${frontendBuildPath}`);
  app.use('/classic', express.static(frontendBuildPath));
  app.get(['/classic', '/classic/*'], (_req, res) => {
    res.sendFile(join(frontendBuildPath, 'index.html'));
  });
}

if (phoneBuildPath) {
  console.log(`Serving the phone app at / from: ${phoneBuildPath}`);
  const queryOf = (url: string) => {
    const q = url.indexOf('?');
    return q >= 0 ? url.slice(q) : '';
  };
  // The app used to live at /phone/. An old service worker there can still
  // fetch its files (sw.js, push-target.js, icons); every other /phone address (the Android
  // shell's old server URL, an old install, a push tap) lands on the front
  // door with its query kept.
  app.use('/phone', express.static(phoneBuildPath, { index: false }));
  app.get(['/phone', '/phone/*'], (req, res) => {
    res.redirect(302, '/' + queryOf(req.originalUrl));
  });
  app.use('/assets', compressedAssets(phoneBuildPath));
  // Pictures, sounds and fonts keep for a week so the phone stops asking about
  // each one on every load; the page itself, the service worker and the manifest
  // are always re-checked. Changed art must ship under a new file name.
  app.use(express.static(phoneBuildPath, {
    setHeaders(res, filePath) {
      if (/\.(png|jpe?g|webp|gif|svg|ico|mp3|wav|ogg|m4a|woff2?|ttf|otf)$/i.test(filePath)) {
        res.setHeader('Cache-Control', 'public, max-age=604800');
      }
    },
  }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/ws')) return next();
    res.sendFile(join(phoneBuildPath, 'index.html'));
  });
} else if (frontendBuildPath) {
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/ws')) return next();
    res.redirect(302, '/classic/');
  });
} else {
  console.log('No frontend build found — use Vite dev server on :5173');
}

// Global error handler — must be after all routes
app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// Create HTTP server
const server = createServer(app);

// Initialize agent service (shared between WebSocket and orchestrator)
const agentService = new AgentService();

// Initialize voice service
const voiceService = new VoiceService();
setVoiceService(voiceService);

// Initialize push service
// VAPID resolves through the BYOK store (DB → env). Read at boot, so a
// saved value takes effect on the next restart.
const pushService = new PushService(
  getSecret('vapid_public_key'),
  getSecret('vapid_private_key'),
  getSecret('vapid_contact'),
);
agentService.setPushService(pushService);
// The Discord gateway's mention notifications reach it through getPushService().
setPushService(pushService);
import('./services/limit-watch.js').then(m => m.startLimitWatch({
  push: pushService,
  voiceUsage: () => voiceService.getElevenLabsUsage(),
}));
// Heartbeat idle outbox watcher notifies through the same service — a
// background-task finding delivered out-of-turn pushes like any reply.
setHeartbeatPushService(pushService);

// Initialize Discord gateway (config-gated with env fallback)
import { getConfigBool } from './services/db.js';

let discordService: DiscordService | null = null;

// Check config DB first, fall back to config file / env var for first boot
const discordEnabled = getConfigBool('discord.enabled', config.discord.enabled);
if (discordEnabled && getSecret('discord_bot_token')) {
  discordService = new DiscordService(agentService, registry);
  discordService.start();
}

// Initialize Telegram gateway (config-gated with env fallback)
let telegramService: TelegramService | null = null;

const telegramEnabled = getConfigBool('telegram.enabled', config.telegram.enabled);
if (telegramEnabled && getSecret('telegram_bot_token')) {
  telegramService = new TelegramService(agentService, registry, voiceService);
  telegramService.start();
}

// Initialize orchestrator
const orchestrator = new Orchestrator(agentService, pushService);
// The Integrations switch can stop the orchestrator; a stop has to survive
// a restart, so boot only starts it when the flag is on.
if (config.orchestrator.enabled !== false) orchestrator.start();

// Make orchestrator, agent, voice, push, and discord services available to route handlers
app.locals.orchestrator = orchestrator;
app.locals.agentService = agentService;
app.locals.voiceService = voiceService;
app.locals.pushService = pushService;
app.locals.discordService = discordService;
app.locals.telegramService = telegramService;
app.locals.connectionCount = () => registry.getCount();

// Wire gateway services for status reporting
setGatewayServices({ discord: discordService, telegram: telegramService });

// Attach WebSocket server
console.log('Initializing WebSocket server...');
const wss = createWebSocketServer(server, agentService, orchestrator);
console.log('WebSocket server initialized');
startMemoryProfiler();
startMemoryMonitor();

// Start server — hand the internal app the same live services the public
// app carries, or its routes answer "not configured" for healthy services.

server.listen(PORT, HOST, () => {
  startAllowanceJobs();
  // Pigeon Post's arrival bell: a landed bird pings the owner's phone, and only the phone.
  void Promise.all([import('./services/pigeon-post-house.js'), import('./services/db.js')]).then(([pigeons, { getDb }]) =>
    pigeons.startPigeonBell({ loft: () => pigeons.housePigeonPost(getDb()), notify: (notice) => pushService.sendAlways(notice) }),
  ).catch((error) => console.error('[pigeon-post] arrival bell did not start:', error));
  // The shop bell: a new paid Etsy order pings the owner's phone, and only the phone. It only reads.
  void import('./services/shop-bell.js').then((bell) => bell.startShopBell({ notify: (notice) => pushService.sendAlways(notice) }))
    .catch((error) => console.error('[shopkeeper] the bell did not start:', error));
  // Postscripts and shown letters reach the companions as one ordinary turn in their own chat lane.
  void Promise.all([import('./services/pigeon-post-house.js'), import('./services/db/routing.js')]).then(([pigeons, routing]) =>
    pigeons.setPigeonVoices({
      busy: () => agentService.isProcessing(),
      ask: (prompt) => agentService.processAutonomous(routing.resolveRoutingThread('wake', registry).id, prompt),
      owner: () => getBytelightConfig().identity.user_name || 'The owner',
    }),
  ).catch((error) => console.error('[pigeon-post] the companions could not be reached for postscripts:', error));
  // Questing drafts on the Claude subscription lane are handed to the warm conversation itself
  // (her choice, 2026-12-07), by the same door as a wake, but off the record: nothing is saved to any chat.
  void Promise.all([import('./services/boss-companion.js'), import('./services/db/routing.js')]).then(([questing, routing]) =>
    questing.setWarmDraftVoice({
      busy: () => agentService.isProcessing(),
      // Off the record: the answer goes back to the game and is never saved into a chat or pushed to her phone.
      ask: (prompt) => agentService.processAutonomous(routing.resolveRoutingThread('wake', registry).id, prompt, undefined, { offTheRecord: true }),
    }),
  ).catch((error) => console.error('[questing] the companions could not be reached for game drafts:', error));
  console.log(`Server running at http://${HOST}:${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`Auth enabled: ${config.auth.password ? 'yes' : 'no'}`);
  console.log(`Companion: ${config.identity.companion_name} | User: ${config.identity.user_name}`);
  // A restart is only proof when the newly loaded process verifies its own
  // database, phone artifact and scheduled-work registration. The result is
  // written to Status → Maintenance and promotes eligible built repairs from
  // "waiting for restart" to "verified live".
  setTimeout(() => {
    const compiledAt = (() => { try { return statSync(__filename).mtime; } catch { return new Date(); } })();
    void verifyMaintenanceStartup(dataDir, {
      compiledAt,
      phoneBuildPath: phoneBuildPath ?? null,
      databaseCheck: () => String(db.pragma('quick_check', { simple: true })),
      scheduleCheck: async () => (await orchestrator.getStatus()).filter((task) => task.enabled).length,
    }).catch((error) => console.error('[maintenance] startup verification failed:', error));
  }, 1_000).unref();
  // Phone turns the last restart cut off. A short wait first, so the lanes
  // and MCP servers have come up before anyone answers.
  setTimeout(() => {
    recoverCutOffTurns(agentService).catch((err) => console.error('[turn-leases] Recovery failed:', err));
    // The Theater's Mouth: a night left live and playing across a reload
    // starts listening for beats again (services/theater-mouth.ts).
    try { armTheaterMouth(agentService); } catch (err) { console.error('[theater] could not re-arm the Mouth:', err); }
  }, 10_000).unref();
});

// Graceful shutdown — unified handler
let shuttingDown = false;
async function gracefulShutdown(signal: string): Promise<void> {
  if (shuttingDown) return; // Prevent double-shutdown
  shuttingDown = true;
  console.log(`${signal} received, shutting down gracefully...`);

  // 0. Keep the leases of turns still running: the abort below cuts them off,
  // and the next boot picks them back up (services/db/turn-leases.ts).
  holdTurnLeases();

  // 1. Abort any active Claude query first (prevents orphaned SDK subprocess)
  agentService.stopGeneration();

  // 1b. Reap any warm Claude CLI heartbeat sessions. Idempotent and a no-op
  // on an empty session map (nothing is spawned while
  // CLAUDE_CLI_HEARTBEAT_ENABLED is off), so this is safe to call
  // unconditionally and gives the CLI lane a clean subprocess teardown.
  try { shutdownAllHeartbeats(); } catch { /* best-effort */ }

  // 1c. Release supervisor ownership while leaving the detached, private
  // Codex app-server warm for the next backend process to adopt.
  try { void codexSupervisor.stop(); } catch { /* best-effort */ }

  // 1d. Close MCP transports owned by this HTTP process. The Codex daemon
  // reconnects to the next backend using the persisted private credential.
  try { await closeBeltMcpSessions(); } catch { /* best-effort */ }
  try { await closeMcpJsonClients(); } catch { /* best-effort */ }
  try { stopMemoryRounds(); } catch { /* best-effort */ }
  try { shutdownEmbeddings(); } catch { /* best-effort */ }

  // 2. Stop orchestrator (clears all intervals/crons)
  orchestrator.stop();
  try { stopTheaterMouth(); } catch { /* best-effort */ }

  // 3. Stop gateway services
  if (discordService) await discordService.stop().catch(() => {});
  if (telegramService) await telegramService.stop().catch(() => {});

  // 3b. Close the internal (loopback) listener


  // 4. Close WebSocket connections
  wss.clients.forEach(ws => ws.close());
  wss.close();

  // 5. Close HTTP server and database
  server.close(() => {
    console.log('Server closed');
    db.close();
    process.exit(0);
  });

  // 6. Safety timeout — force exit if cleanup hangs
  setTimeout(() => {
    console.error('Graceful shutdown timed out after 8s — force exiting');
    process.exit(1);
  }, 8000).unref();
}


process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// ---------------------------------------------------------------------------
// Global fallback for transient socket errors (belt + suspenders)
// Primary fix is in agent.ts — this catches any escapes from third-party SDKs
// ---------------------------------------------------------------------------

const TRANSIENT_SOCKET_ERROR_CODES = new Set(['EPIPE', 'ECONNRESET', 'ECONNABORTED', 'ETIMEDOUT']);

function isTransientSocketError(err: unknown): boolean {
  const anyErr = err as any;
  return TRANSIENT_SOCKET_ERROR_CODES.has(anyErr?.code);
}

process.on('uncaughtException', (err) => {
  if (isTransientSocketError(err)) {
    console.warn('[Process] Transient socket error (uncaughtException, suppressed):', (err as any).code);
    return; // Don't crash
  }
  console.error('[Process] Uncaught exception:', err);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  if (isTransientSocketError(reason)) {
    console.warn('[Process] Transient socket error (unhandledRejection, suppressed):', (reason as any).code);
    return; // Don't crash
  }
  console.error('[Process] Unhandled rejection:', reason);
  process.exit(1);
});
