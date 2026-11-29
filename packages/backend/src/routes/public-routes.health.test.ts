import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createServer } from 'node:http';
import { createPublicRoutes } from './public-routes.js';

test('health reports the live websocket connection count supplied by the server', async () => {
  const app = express();
  app.locals.connectionCount = () => 3;
  app.use('/api', createPublicRoutes());
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('test server did not bind');

  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/api/health`);
    assert.equal(response.status, 200);
    const body = await response.json() as { connections: number };
    assert.equal(body.connections, 3);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
