const test = require('node:test');
const assert = require('node:assert');
const app = require('../server');
const APP_VERSION = require('../version');
const SRSExport = require('../public/srs-export');

test('health, metrics, config, and static SRS assets', async () => {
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
  const srsRes = await fetch(base + '/srs-export.js');
  assert.strictEqual(srsRes.status, 200);
  server.close();
});

test('SRSExport filters by priority/type/status and generates Markdown and valid DOCX ZIP', () => {
  const sampleItems = [
    { title: 'Export logs', description: 'CSV export', priority: 'low', req_type: 'functional', status: 'todo', created_at: '2026-01-01T00:00:00Z' },
    { title: 'User login', description: 'OAuth2 & MFA', priority: 'high', req_type: 'functional', status: 'in_progress', created_at: '2026-01-02T00:00:00Z' },
    { title: '99.9% Uptime', description: 'Multi-replica SLA', priority: 'medium', req_type: 'non_functional', status: 'done', created_at: '2026-01-03T00:00:00Z' },
  ];
  const doc = {
    projectTitle: 'Billing Portal',
    version: '2.0',
    author: 'QA Team',
    purpose: 'Define requirements for Billing Portal.',
    useCases: 'UC-01: Sign in',
  };

  const allSorted = SRSExport.prepareRequirements(sampleItems, {
    priorities: ['high', 'medium', 'low'],
    types: ['functional', 'non_functional'],
    statuses: ['todo', 'in_progress', 'done'],
    groupBy: 'priority',
  });
  assert.deepStrictEqual(allSorted.map((r) => r.priority), ['high', 'medium', 'low']);
  assert.deepStrictEqual(allSorted.map((r) => r.reqId), ['FR-001', 'NFR-001', 'FR-002']);

  const highOnly = SRSExport.prepareRequirements(sampleItems, {
    priorities: ['high'],
    statuses: ['todo', 'in_progress', 'done'],
  });
  assert.strictEqual(highOnly.length, 1);
  assert.strictEqual(highOnly[0].title, 'User login');

  const md = SRSExport.buildSrsMarkdown(doc, sampleItems, { priorities: ['high', 'medium'], statuses: ['in_progress', 'done'] });
  assert.ok(md.includes('# Software Requirements Specification (SRS)'));
  assert.ok(md.includes('Billing Portal'));
  assert.ok(md.includes('FR-001: User login'));
  assert.ok(md.includes('NFR-001: 99.9% Uptime'));
  assert.ok(!md.includes('Export logs'));

  const docxBytes = SRSExport.buildSrsDocxBytes(doc, sampleItems, { priorities: ['high', 'low'], statuses: ['todo', 'in_progress'] });
  assert.ok(docxBytes instanceof Uint8Array);
  assert.strictEqual(docxBytes[0], 0x50);
  assert.strictEqual(docxBytes[1], 0x4b);
  assert.strictEqual(docxBytes[2], 0x03);
  assert.strictEqual(docxBytes[3], 0x04);
  const text = Buffer.from(docxBytes).toString('utf8');
  assert.ok(text.includes('[Content_Types].xml'));
  assert.ok(text.includes('word/document.xml'));
  assert.ok(text.includes('Billing Portal'));
  assert.ok(text.includes('User login'));
  assert.ok(text.includes('HIGH'));
  assert.ok(text.includes('LOW'));
});
