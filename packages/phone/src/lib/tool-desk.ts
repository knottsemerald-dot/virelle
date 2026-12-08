// Desktop look (her design, 2026-12-08): the tools.log window gives each tool
// call a plain short name. The real wire name stays on the opened slip.
import { humanizeToolName, toolFamily, type ToolFamily } from './tool-names';

const NATIVE: Record<string, string> = {
  Bash: 'run', Read: 'read', Edit: 'edit', MultiEdit: 'edit', Write: 'write', NotebookEdit: 'edit',
  Grep: 'search', Glob: 'find', WebFetch: 'fetch', WebSearch: 'search', Agent: 'helper', Task: 'helper',
  TodoWrite: 'list', ToolSearch: 'tools', Skill: 'skill', Monitor: 'watch', TaskStop: 'stop',
};
const FAMILY_WORD: Record<ToolFamily, string> = { memory: 'memory', comms: 'message', creation: 'make', system: 'tool' };

export function deskToolName(raw: string): string {
  if (!raw) return 'tool';
  if (NATIVE[raw]) return NATIVE[raw];
  const family = toolFamily(raw);
  if (family === 'memory') return 'memory';
  const label = humanizeToolName(raw);
  const tail = (label.includes(' · ') ? label.split(' · ').pop()! : label).trim().toLowerCase();
  if (!tail || tail.length > 16) return FAMILY_WORD[family];
  return tail;
}

/** Summary counts for the strip on top of tools.log. */
export function toolTally(tools: { isError?: boolean; output?: string }[], live: boolean): { done: number; running: number; errors: number } {
  let done = 0, running = 0, errors = 0;
  for (const t of tools) {
    if (t.isError) errors += 1;
    else if (live && t.output === undefined) running += 1;
    else done += 1;
  }
  return { done, running, errors };
}
