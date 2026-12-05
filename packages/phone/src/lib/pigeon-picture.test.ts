import test from 'node:test';
import assert from 'node:assert/strict';
import { fitWithin, pictureFromDataUrl } from './pigeon-picture';

test('a picture is scaled to fit, keeps its shape, and is never blown up', () => {
  assert.deepEqual(fitWithin(4000, 3000, 1600), { width: 1600, height: 1200 });
  assert.deepEqual(fitWithin(3000, 4000, 1600), { width: 1200, height: 1600 });
  assert.deepEqual(fitWithin(800, 600, 1600), { width: 800, height: 600 });
  assert.deepEqual(fitWithin(5000, 10, 1600), { width: 1600, height: 3 });
  assert.deepEqual(fitWithin(0, 0, 1600), { width: 1, height: 1 });
});

test('a drawn picture becomes the type-and-data pair a bird can carry, or nothing', () => {
  assert.deepEqual(pictureFromDataUrl('data:image/jpeg;base64,AAAA'), { type: 'image/jpeg', data: 'AAAA' });
  assert.deepEqual(pictureFromDataUrl('data:image/webp;base64,QUJD'), { type: 'image/webp', data: 'QUJD' });
  assert.equal(pictureFromDataUrl('data:text/html;base64,AAAA'), null);
  assert.equal(pictureFromDataUrl('data:image/png,not-base64'), null);
  assert.equal(pictureFromDataUrl('nonsense'), null);
});
