import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const tmpRoot = mkdtempSync(join(tmpdir(), 'orchestrator-failsafe-test-'));
process.env.RESONANT_HOME = tmpRoot;
writeFileSync(join(tmpRoot, 'config.yaml'), 'agent:\n  cwd: .\n  model: claude-sonnet-4-6\n');

const mod = await import('./orchestrator.js');

describe('failsafe thresholds are hours', () => {
  it('does not interpret 120 as two hours', () => {
    assert.equal(mod.failsafeTierForHours(2.1, { gentle: 120, concerned: 720, emergency: 1440 }), null);
    assert.equal(mod.failsafeTierForHours(121, { gentle: 120, concerned: 720, emergency: 1440 }), 'gentle');
    assert.equal(mod.failsafeTierForHours(721, { gentle: 120, concerned: 720, emergency: 1440 }), 'concerned');
    assert.equal(mod.failsafeTierForHours(1441, { gentle: 120, concerned: 720, emergency: 1440 }), 'emergency');
  });
});

describe('every scheduled companion wake has a prompt', () => {
  it('keeps the task registry and prompt registry in sync', () => {
    const prompts = mod.getDefaultWakePrompts('TestUser');
    const missing = mod.DEFAULT_TASKS.filter((task: { wakeType: string }) => task.wakeType !== 'memory_diet' && !prompts[task.wakeType]);
    assert.deepEqual(missing, []);
  });
});
