const test = require('node:test');
const assert = require('node:assert');
const ReqTheme = require('../public/theme');

test('resolveTheme respects saved preference over system preference', () => {
  assert.strictEqual(ReqTheme.resolveTheme('dark', false), 'dark');
  assert.strictEqual(ReqTheme.resolveTheme('light', true), 'light');
});

test('resolveTheme falls back to prefersDark when saved value is missing or invalid', () => {
  assert.strictEqual(ReqTheme.resolveTheme(null, true), 'dark');
  assert.strictEqual(ReqTheme.resolveTheme(undefined, false), 'light');
  assert.strictEqual(ReqTheme.resolveTheme('auto', true), 'dark');
});

test('nextTheme toggles between dark and light', () => {
  assert.strictEqual(ReqTheme.nextTheme('light'), 'dark');
  assert.strictEqual(ReqTheme.nextTheme('dark'), 'light');
});
