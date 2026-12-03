import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_TASKS, getDefaultWakePrompts } from './orchestrator.js';
describe('daily newspaper press', () => {
  it('registers a daily persisted edition with sourced outside stories', () => {
    const task = DEFAULT_TASKS.find(value => value.wakeType === 'virelle_post');
    assert.ok(task);
    assert.equal(task.cronExpr, '15 7 * * *');
    assert.equal(task.category, 'routine');
    const prompt = getDefaultWakePrompts('Owner').virelle_post;
    assert.match(prompt, /post publish/);
    assert.match(prompt, /HTTPS source link/);
    assert.match(prompt, /engraving/);
    assert.match(prompt, /post digest 24/);
    assert.match(prompt, /GOSSIP/);
  });
});
