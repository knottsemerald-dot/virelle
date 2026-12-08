import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shapeOutline } from './studio-desk';

test('a shape chip draws a tiny outline of itself', () => {
  assert.deepEqual(shapeOutline('1024×1024'), { width: 14, height: 14 });
  assert.deepEqual(shapeOutline('1024×1536'), { width: 9, height: 14 });
  assert.deepEqual(shapeOutline('1536x658'), { width: 14, height: 6 });
  assert.equal(shapeOutline(undefined), null);
  assert.equal(shapeOutline('custom'), null);
});

test('a gallery picture is named like a short file', async () => {
  const { pictureFileName } = await import('../components/studio/StudioGalleryView');
  assert.equal(pictureFileName({ id: 'studio_2026-12-07_0412.png', mediaType: 'image' } as never), '026_12_07_0412.png');
  assert.equal(pictureFileName({ id: 'clip.final.mp4', mediaType: 'video' } as never), 'clip_final.mp4');
  assert.equal(pictureFileName({ id: '', mediaType: 'image' } as never), 'picture.png');
});
