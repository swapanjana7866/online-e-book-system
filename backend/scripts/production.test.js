import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';

process.env.SERVE_FRONTEND = 'true';
const { default: app } = await import('../src/app.js');

test('the production server serves the React build and preserves API responses', async (context) => {
  const server = app.listen(0, '127.0.0.1');
  context.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;

  const home = await fetch(`${base}/`);
  assert.equal(home.status, 200);
  assert.equal(home.headers.get('cache-control'), 'no-cache');
  const html = await home.text();
  const script = html.match(/<script\b[^>]*\bsrc="(\/assets\/[^"]+\.js)"/)?.[1];
  assert.ok(script, 'The HTML references a built JavaScript asset');

  const asset = await fetch(`${base}${script}`);
  assert.equal(asset.status, 200);
  assert.match(asset.headers.get('cache-control'), /immutable/);
  await asset.arrayBuffer();

  const deepLink = await fetch(`${base}/books/example/read`);
  assert.equal(deepLink.status, 200);
  assert.equal(await deepLink.text(), html);

  assert.equal((await fetch(`${base}/librarian/login`)).status, 200);
  process.env.JWT_SECRET = crypto.randomUUID();
  process.env.LIBRARIAN_ID = 'test-librarian';
  process.env.LIBRARIAN_PASSWORD = crypto.randomUUID();
  const login = (path, body) => fetch(`${base}/api/auth/${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  assert.equal((await login('login', { loginRole: 'librarian' })).status, 400);
  assert.equal((await login('librarian/login', { id: 'test-librarian' })).status, 401);
  const staff = await login('librarian/login', { id: process.env.LIBRARIAN_ID, password: process.env.LIBRARIAN_PASSWORD });
  assert.equal(staff.status, 200);
  const session = await staff.json();
  assert.equal(session.user.role, 'librarian');
  assert.equal(JSON.stringify(session).includes(process.env.LIBRARIAN_PASSWORD), false);
  const headers = { Authorization: `Bearer ${session.token}` };
  assert.equal((await fetch(`${base}/api/auth/me`, { headers })).status, 200);
  assert.equal((await fetch(`${base}/api/admin/books`)).status, 401);
  process.env.LIBRARIAN_PASSWORD = crypto.randomUUID();
  assert.equal((await fetch(`${base}/api/auth/me`, { headers })).status, 401);

  for (const path of ['/api/missing', '/assets/missing.js']) {
    const missing = await fetch(`${base}${path}`);
    assert.equal(missing.status, 404, path);
    assert.equal((await missing.json()).status, 'error');
  }

  const health = await fetch(`${base}/api/health`);
  assert.equal(health.status, 503);
  assert.equal((await health.json()).database, 'disconnected');
});
