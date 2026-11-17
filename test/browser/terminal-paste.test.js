/* Terminal (4.3): pasting a whole script (blank lines, comments, functions over several lines, loops) runs all of it as one
   input, like zsh: its lines are shown after "> ", then the output, with no prompt in between. (Before beta 3 it stopped at the
   first blank line; before beta 6 every line ran as its own command, each with a prompt.) */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

const SCRIPT = `#!/bin/sh

# a comment
GREEN='\\033[1;32m'
RESET='\\033[0m'

ok() {
    printf "\${GREEN}[  OK  ]\${RESET} %s\\n" "$1"
}

for i in 1 2; do
    ok "step $i"
done

printf "\${RESET}"
echo "Welcome to PatOS."
`;

test('a pasted script with blank lines and functions runs to the end', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1200, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  await page.evaluate(async () => { const w = PatOS.launch('terminal'); await w.terminal.ready; window.__w = w; });
  await page.waitForTimeout(400);
  await page.evaluate((s) => { const ta = document.querySelector('.tm-xterm textarea'); ta.focus(); const dt = new DataTransfer(); dt.setData('text/plain', s); ta.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, SCRIPT);
  await page.waitForFunction(() => /Welcome to PatOS\.\n/.test(window.__w.terminal.text() + '\n'), null, { timeout: 15000 });
  const text = await page.evaluate(() => window.__w.terminal.text());
  assert.match(text, /\[ {2}OK {2}\] step 1\n[\s\S]*\[ {2}OK {2}\] step 2/);
  assert.doesNotMatch(text, /syntax error/);
  // one input, like zsh: the pasted lines are shown after "> ", then the output, with no prompt in between
  assert.equal((text.match(/@patos ~ % /g) || []).length, 2, 'one prompt before the paste, one after: ' + text);
  assert.match(text, /\n> GREEN=/);
  assert.doesNotMatch(text, /^%$/m, 'no stray % marker after output that only changed colors');
  assert.deepEqual(errors, []); await page.close();
});
