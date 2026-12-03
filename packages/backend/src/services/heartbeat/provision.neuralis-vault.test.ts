/**
 * Neuralis credentials saved through Settings live in the encrypted vault, not
 * the process environment. A Claude lane must still get its wire to the brain:
 * the config names the key by reference, and only the child env carries it.
 */

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const tmpRoot = mkdtempSync(join(homedir(), '.provision-neuralis-vault-test-'));
process.env.RESONANT_HOME = tmpRoot;
writeFileSync(join(tmpRoot, 'config.yaml'), 'agent:\n  cwd: .\n  model: claude-sonnet-4-6\n');
delete process.env.MIND_API_URL;
delete process.env.MIND_API_KEY;
const SECRET = 'vault-only-key-never-on-disk';
const keyPath = join(tmpRoot, 'vault.key');

const { initDb } = await import('../db.js');
const { provisionVaultKey } = await import('../credential-vault.js');
const { setSecret, deleteSecret } = await import('../secrets.js');
const {
  buildNeuralisMcpConfig, provisionSessionDir, withMindKey, NEURALIS_MCP_FILENAME,
} = await import('./provision.js');

before(() => {
  provisionVaultKey(keyPath);
  process.env.VIRELLE_VAULT_KEY_FILE = keyPath;
  initDb(join(tmpRoot, 'test.db'));
  setSecret('mind_api_url', 'https://brain.example.dev/');
  setSecret('mind_api_key', SECRET);
});
after(() => { rmSync(tmpRoot, { recursive: true, force: true }); });

test('vault-held credentials produce the lane wire without touching process env', () => {
  const servers = JSON.parse(buildNeuralisMcpConfig()!).mcpServers;
  assert.equal(servers['neuralis-core'].url, 'https://brain.example.dev/mcp/core');
  assert.equal(servers.neuralis.url, 'https://brain.example.dev/mcp');
  assert.equal(process.env.MIND_API_KEY, undefined);
});

test('the provisioned lane references the key and documents both doors', () => {
  const dir = join(tmpRoot, 'lane');
  provisionSessionDir(dir);
  const text = readFileSync(join(dir, NEURALIS_MCP_FILENAME), 'utf8');
  assert.ok(!text.includes(SECRET));
  assert.ok(text.includes('Bearer ${MIND_API_KEY}'));
  const doc = readFileSync(join(dir, 'CLAUDE.md'), 'utf8');
  assert.ok(doc.includes('mcp__neuralis-core__'));
});

test('only the child env receives the vault key', () => {
  const env = withMindKey({ PATH: '/bin' });
  assert.equal(env.MIND_API_KEY, SECRET);
  assert.equal(process.env.MIND_API_KEY, undefined);
});

test('an explicit environment key is left alone', () => {
  assert.equal(withMindKey({ MIND_API_KEY: 'operator-env' }).MIND_API_KEY, 'operator-env');
});

test('removing the vault key removes the wire', () => {
  deleteSecret('mind_api_key');
  assert.equal(buildNeuralisMcpConfig(), null);
  const dir = join(tmpRoot, 'lane-off');
  provisionSessionDir(dir);
  assert.equal(existsSync(join(dir, NEURALIS_MCP_FILENAME)), false);
  assert.equal(withMindKey({}).MIND_API_KEY, undefined);
});
