import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// With the Desktop look "on", each Integrations piece must draw its first state without throwing.
test('integrations desk branches draw their first state', async () => {
  (globalThis as any).document = { documentElement: { classList: { contains: (c: string) => c === 'dk-on' } }, getElementById: () => null };
  (globalThis as any).window = (globalThis as any).window ?? { location: { origin: 'https://house.example' }, addEventListener() {}, removeEventListener() {} };
  const { DEFAULT_THEME } = await import('../lib/theme').then((m: any) => ({ DEFAULT_THEME: m.DEFAULT_THEME ?? m.defaultTheme ?? m.DEFAULT_THEME_CONFIG }));
  const themeConfig: any = DEFAULT_THEME ?? { light: {}, dark: {} };
  const props = { themeConfig, themeMode: 'light' as const, onClose() {}, embedded: true };
  const names: Array<[string, string]> = [
    ['./IntegrationsToggles', 'IntegrationsToggles'], ['./ProvidersApp', 'ProvidersApp'], ['./GoogleDriveApp', 'GoogleDriveApp'],
    ['./RoutingPanel', 'RoutingPanel'], ['./SecretsManager', 'SecretsManager'], ['./McpApp', 'McpApp'], ['./DiscordApp', 'DiscordApp'], ['./DiscordRules', 'DiscordRules'],
  ];
  for (const [file, name] of names) {
    const mod: any = await import(file);
    const html = renderToStaticMarkup(React.createElement(mod[name], props));
    assert.match(html, /dk-/, `${name} drew desk markup`);
    console.log(name, html.length, (html.match(/dk-bar-title">([^<]+)/g) || []).map((x) => x.split('>')[1]).join(', '));
  }
});
