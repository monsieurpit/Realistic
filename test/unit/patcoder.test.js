/* PatCode's coding helpers (js/apps/patcoder.js, 5.0): the reading-loop watch, reading past the end, and the fix hints
   for mistakes the nightly loop found. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');

global.window = global; global.PatOS = global.PatOS || {};
require(path.join(__dirname, '..', '..', 'js', 'apps', 'patcoder.js'));
const C = global.PatOS.patCoder;

test('reading the same file again and again without changing it: a note from the 3rd read, a stop at the 7th', () => {
  const rw = C.readWatch(); const read = (name) => rw('read_file', { name }, { name, lines: 11, content: '…' });
  assert.equal(read('styles.pitoss').out.reading_loop, undefined); read('styles.pitoss');
  const third = read('styles.pitoss'); assert.match(third.out.reading_loop, /read styles\.pitoss 3 times[\s\S]*nothing after line 11/); assert.equal(third.stop, false);
  // other files count on their own; a change starts the count again
  assert.equal(read('main.pitx').out.reading_loop, undefined);
  rw('edit_file', { name: 'styles.pitoss' }, { edited: 'styles.pitoss' }); assert.equal(read('styles.pitoss').out.reading_loop, undefined);
  for (let i = 0; i < 5; i++) read('styles.pitoss'); assert.equal(read('styles.pitoss').stop, true);
  // a refused change is not a change
  const rw2 = C.readWatch(); for (let i = 0; i < 2; i++) rw2('read_file', { name: 'a.pit' }, { lines: 3 });
  rw2('edit_file', { name: 'a.pit' }, { error: 'NOT SAVED' }); assert.ok(rw2('read_file', { name: 'a.pit' }, { lines: 3 }).out.reading_loop);
});

test('past the end of a file is said plainly', () => {
  assert.match(C.pastEnd(11, 12).error, /only 11 lines[\s\S]*line 12/);
});

test('fix hints for the nightly loop’s new mistakes: test syntax, and ";" in markup', () => {
  assert.match(C.hint('test "average" {\n}', { line: 1, message: 'Unexpected text.' }), /test\("its name", \(\) => \{[\s\S]*expect\(add\(2, 3\), 5\)/);
  assert.match(C.hint('x', { line: 1, message: "Unexpected ';' inside {}" }), /calls ONE function/);
  assert.match(C.hint('x', { line: 1, message: "Unexpected '=' inside {}" }), /calls ONE function/);
  assert.match(C.hint('share average, largest', { line: 1, message: "Expected pit, lock, kind, a function or { names } after 'share'" }), /share average\(list\) => \{/);
  assert.match(C.hint('add { countWords } from "./words.pit"', { line: 1, message: "Unexpected '{'." }), /PitCode imports with use/);
  assert.match(C.hint('add countWords from "./words.pit"', { line: 1, message: "Unexpected 'countWords'." }), /PitCode imports with use/);
  assert.equal(C.hint('use { a } from "./a.pit"', { line: 1, message: 'Unexpected x' }), null);
  assert.match(C.hint('from "./stats" import { average }', { line: 1, message: 'Unexpected text.' }), /use \{ average, largest \} from "\.\/stats\.pit"/);
});
