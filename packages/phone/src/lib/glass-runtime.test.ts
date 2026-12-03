import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('mounted wallpaper owns texture, moving wallpaper and painted frost effects',()=>{
 const app=readFileSync(new URL('../App.tsx',import.meta.url),'utf8');
 const background=readFileSync(new URL('../components/ThemedAppBackground.tsx',import.meta.url),'utf8');
 assert.match(app,/<ThemedAppBackground theme=\{theme\}/);
 assert.doesNotMatch(app,/function AppBackground\(/);
 assert.match(background,/bakeTexture\(texSrc, texAlpha\)/);
 assert.match(background,/paintFrost\(frostSrc/);
 assert.match(background,/<MovingBackground url=\{moving.url\}/);
 assert.ok(background.indexOf('bakeTexture(texSrc')<background.indexOf('if (!source) return null'));
});
test('library selections are immediately visible and hidden textures offer recovery',()=>{
 const card=readFileSync(new URL('../components/GlassCard.tsx',import.meta.url),'utf8');
 assert.match(card,/textureAssetId \? 'texture'/);
 assert.match(card,/textureStrength: 100, opacity: textureAssetId \? 0/);
 assert.match(card,/Show my texture/);
 assert.match(card,/aria-label=\{label\}/);
});
test('texture is the top layer and blends over the chosen glass colour',()=>{
 const css=readFileSync(new URL('../index.css',import.meta.url),'utf8');
 assert.match(css,/background-image:\s*var\(--bl-tex-image\),\s*linear-gradient\(var\(--bl-glass\), var\(--bl-glass\)\)/);
 assert.match(css,/background-blend-mode:\s*var\(--bl-tex-blend, normal\), normal/);
});
