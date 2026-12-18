const test = require('node:test');
const assert = require('node:assert');
const ReqExport = require('../public/req-export');

test('toCsv and toJson handle empty lists', () => {
  assert.strictEqual(ReqExport.toCsv([]), 'Title,Description,Type,Priority,Status,Created At');
  assert.strictEqual(ReqExport.toJson(null), '[]');
});

test('csvCell escapes quotes, commas, and newlines', () => {
  assert.strictEqual(ReqExport.csvCell('plain'), 'plain');
  assert.strictEqual(ReqExport.csvCell('a, b'), '"a, b"');
  assert.strictEqual(ReqExport.csvCell('say "hi"'), '"say ""hi"""');
  assert.strictEqual(ReqExport.csvCell('line1\nline2'), '"line1\nline2"');
  assert.strictEqual(ReqExport.csvCell('line1\r\nline2'), '"line1\r\nline2"');
});

test('csvCell neutralises spreadsheet formula injection', () => {
  assert.strictEqual(ReqExport.csvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.strictEqual(ReqExport.csvCell('+1+1'), "'+1+1");
  assert.strictEqual(ReqExport.csvCell('-cmd'), "'-cmd");
  assert.strictEqual(ReqExport.csvCell('@SUM(1,2)'), '"@SUM(1,2)"'.replace('@', "'@"));
});

test('toCsv and toJson serialize requirement rows accurately', () => {
  const items = [
    {
      title: 'Auth, Login',
      description: 'Use "OAuth2"\nwith MFA',
      req_type: 'functional',
      priority: 'high',
      status: 'in_progress',
      created_at: '2026-01-02T00:00:00Z',
    },
    {
      title: '=1+1',
      description: '',
      req_type: 'non_functional',
      priority: 'low',
      status: 'todo',
      created_at: '2026-01-03T00:00:00Z',
    },
  ];

  const csv = ReqExport.toCsv(items);
  const lines = csv.split('\n');
  assert.strictEqual(lines[0], 'Title,Description,Type,Priority,Status,Created At');
  assert.ok(csv.includes('"Auth, Login"'));
  assert.ok(csv.includes('"Use ""OAuth2""\nwith MFA"'));
  assert.ok(csv.includes("'=1+1"));

  const parsed = JSON.parse(ReqExport.toJson(items));
  assert.strictEqual(parsed.length, 2);
  assert.strictEqual(parsed[0].title, 'Auth, Login');
  assert.strictEqual(parsed[1].req_type, 'non_functional');
});
