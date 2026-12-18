const test = require('node:test');
const assert = require('node:assert');
const ReqStats = require('../public/req-stats');

test('computeReqStats handles empty and non-array inputs', () => {
  const empty = ReqStats.computeReqStats([]);
  assert.deepStrictEqual(empty, {
    total: 0,
    byStatus: { todo: 0, in_progress: 0, done: 0, other: 0 },
    byPriority: { high: 0, medium: 0, low: 0, other: 0 },
    byType: { functional: 0, non_functional: 0, other: 0 },
    completionPct: 0,
  });

  assert.strictEqual(ReqStats.computeReqStats(null).total, 0);
  assert.strictEqual(ReqStats.computeReqStats(undefined).completionPct, 0);
});

test('computeReqStats counts mixed statuses, priorities, and types', () => {
  const items = [
    { status: 'todo', priority: 'high', req_type: 'functional' },
    { status: 'in_progress', priority: 'medium', req_type: 'non_functional' },
    { status: 'done', priority: 'low', req_type: 'functional' },
    { status: 'done', priority: 'high', req_type: 'non_functional' },
  ];
  const res = ReqStats.computeReqStats(items);
  assert.strictEqual(res.total, 4);
  assert.deepStrictEqual(res.byStatus, { todo: 1, in_progress: 1, done: 2, other: 0 });
  assert.deepStrictEqual(res.byPriority, { high: 2, medium: 1, low: 1, other: 0 });
  assert.deepStrictEqual(res.byType, { functional: 2, non_functional: 2, other: 0 });
  assert.strictEqual(res.completionPct, 50);
});

test('computeReqStats rounds completion percentage to nearest integer', () => {
  const oneOfThree = ReqStats.computeReqStats([
    { status: 'done', priority: 'low', req_type: 'functional' },
    { status: 'todo', priority: 'low', req_type: 'functional' },
    { status: 'in_progress', priority: 'low', req_type: 'functional' },
  ]);
  assert.strictEqual(oneOfThree.completionPct, 33);

  const twoOfThree = ReqStats.computeReqStats([
    { status: 'done', priority: 'low', req_type: 'functional' },
    { status: 'done', priority: 'low', req_type: 'functional' },
    { status: 'todo', priority: 'low', req_type: 'functional' },
  ]);
  assert.strictEqual(twoOfThree.completionPct, 67);
});

test('computeReqStats tracks unknown values in other buckets', () => {
  const items = [
    { status: 'blocked', priority: 'critical', req_type: 'security' },
    { status: 'done', priority: 'high' }, // missing req_type defaults to functional
  ];
  const res = ReqStats.computeReqStats(items);
  assert.strictEqual(res.total, 2);
  assert.deepStrictEqual(res.byStatus, { todo: 0, in_progress: 0, done: 1, other: 1 });
  assert.deepStrictEqual(res.byPriority, { high: 1, medium: 0, low: 0, other: 1 });
  assert.deepStrictEqual(res.byType, { functional: 1, non_functional: 0, other: 1 });
  assert.strictEqual(res.completionPct, 50);
});
