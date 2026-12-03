import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const app=readFileSync(new URL('../App.tsx',import.meta.url),'utf8');
test('drafts and previews do not enter either settings sync channel',()=>{
 assert.match(app,/syncStateRef.current = \{ theme: storedTheme, appSettings, contacts \}/);
 const local=app.slice(app.indexOf('// Persist Theme (Local)'),app.indexOf('// Persist Contacts'));
 assert.match(local,/if \(!isLoaded \|\| showSettings\) return/);
 assert.match(app,/settingsSnap.current = \{ theme: storedTheme, settings: appSettings \}/);
});
test('both setup actions are registered and legacy and look schemas have different endpoints',()=>{
 assert.match(app,/registerSyncHandlers\(\{/);
 const modern=readFileSync(new URL('./sync.ts',import.meta.url),'utf8');
 const native=readFileSync(new URL('../bytelight/settings-sync.ts',import.meta.url),'utf8');
 assert.match(modern,/'\/api\/look-sync'/);assert.match(native,/'\/api\/app-settings'/);
});
