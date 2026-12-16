// Pat knows the PatOS version it runs on: {patosCurrentVersion} in the identity, read live from js/version.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const b = await import('../../pat-intelligence/personas/assistant/brain.ts');
const js = fs.readFileSync(path.join(import.meta.dirname, '..', '..', 'js', 'version.js'), 'utf8');
const v = /PatOS\.version\s*=\s*"([^"]+)"/.exec(js)[1];

test('the identity carries the current PatOS version, in both languages', () => {
  assert.match(b.IDENTITY_EN, /\{patosCurrentVersion\}/); assert.match(b.IDENTITY_FR, /\{patosCurrentVersion\}/);
  assert.ok(b.patosCurrentVersion(false).startsWith(v)); assert.ok(b.patosCurrentVersion(true).startsWith(v));
  assert.ok(b.identity(false).includes('current version of PatOS is ' + v)); assert.doesNotMatch(b.identity(false) + b.identity(true), /\{patosCurrentVersion\}/);
});
test('the built system prompt has the version (what the model actually sees)', () => {
  const built = b.build([{ role: 'user', content: 'which version is PatOS at?' }], { lang: 'en', user: 'Sam' });
  assert.ok(JSON.stringify(built).includes('current version of PatOS is ' + v));
});
