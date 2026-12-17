const test = require('node:test');
const assert = require('node:assert');
const app = require('../server');
const APP_VERSION = require('../version');

test('health and metrics endpoints', async () => {
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const h = await (await fetch(base + '/health')).json();
  assert.strictEqual(h.status, 'ok');
  assert.strictEqual(h.version, APP_VERSION);
  const m = await (await fetch(base + '/metrics')).text();
  assert.ok(m.includes('http_requests_total'));
  const cfgJs = await (await fetch(base + '/config.js')).text();
  assert.ok(cfgJs.startsWith('window.APP_CONFIG='));
  const cfg = JSON.parse(cfgJs.slice('window.APP_CONFIG='.length, -1));
  assert.strictEqual(typeof cfg.SUPABASE_URL, 'string');
  assert.strictEqual(typeof cfg.SUPABASE_ANON_KEY, 'string');
  server.close();
});
