'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

test('the active app icon renderer matches frozen PatOS 5.0.2', () => {
  const current = fs.readFileSync(path.join(root, 'js/icons.js'), 'utf8');
  const frozen = fs.readFileSync(path.join(root, 'releases/5.0.2/js/icons.js'), 'utf8');
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const bundles = ['dist/PatOS.html', 'dist/artifact.html']
    .map((file) => fs.readFileSync(path.join(root, file), 'utf8'));

  assert.equal(current, frozen);
  assert.doesNotMatch(index, /icons-unity\.js/);
  assert.equal(fs.existsSync(path.join(root, 'js/icons-unity.js')), false);
  bundles.forEach((bundle) => assert.doesNotMatch(bundle, /PatOS\.unityIcons/));
});
