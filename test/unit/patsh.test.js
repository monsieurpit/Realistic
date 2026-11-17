/* patsh 2 (js/term/shell.js + js/term/coreutils.js), the shell of PatOS Terminal, without a browser: each line is run against
   an in-memory copy of PatOS's files and must print what bash prints (exit codes included). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const memfs = require('./patsh-memfs.js');

global.PatOS = {};
for (const f of ['js/term/shell.js', 'js/term/coreutils.js']) vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', '..', f), 'utf8'), { filename: f });

function shell(seed, answers) {
  const pfs = memfs(Object.assign({ '/Documents/a.txt': 'one\ntwo\nthree\n', '/Documents/b.txt': 'one\n2\nthree\nfour\n', '/Documents/c.csv': 'x,1,red\ny,2,blue\n', '/Desktop': null }, seed || {}));
  const ufs = PatOS.patsh.unixFS(pfs, { home: '/Users/pat', commands: () => PatOS.patshCommands });
  let out = ''; const q = (answers || []).slice();
  const S = PatOS.patsh.createSession({ fs: ufs, home: '/Users/pat', user: 'pat', io: { write: (s) => { out += s; }, writeErr: (s) => { out += s; }, readLine: async () => (q.length ? q.shift() : null), cols: () => 80 } });
  const run = async (line) => { out = ''; const st = await S.run(line); return { out, st }; };
  return { run, S, pfs, ufs };
}
const CASES = [
  // words, quotes and expansions
  ['echo hello   world', 'hello world\n'], ["echo 'a  b' \"c  d\"", 'a  b c  d\n'], ['X=5; echo $X ${X}y "$X"', '5 5y 5\n'], ["X=5; echo '$X'", '$X\n'],
  ['echo {a,b}{1,2}', 'a1 a2 b1 b2\n'], ['echo {1..4}', '1 2 3 4\n'], ['echo {05..07}', '05 06 07\n'], ['echo $((2+3*4)) $((7/2)) $((7%3))', '14 3 1\n'],
  ['echo $(echo nested $(echo deep))', 'nested deep\n'], ['echo `echo tick`', 'tick\n'], ['echo ~', '/Users/pat\n'],
  ['echo ${UNSET:-fallback} ${#HOME} ${HOME##*/} ${HOME%/*}', 'fallback 10 pat /Users\n'], ['F=file.tar.gz; echo ${F%%.*} ${F#*.} ${F/tar/zip}', 'file tar.gz file.zip.gz\n'],
  ['A="x y z"; for w in $A; do echo [$w]; done', '[x]\n[y]\n[z]\n'], ['A="x y"; for w in "$A"; do echo [$w]; done', '[x y]\n'],
  ['set -- a "b c" d; echo $#; for x in "$@"; do echo $x; done', '3\na\nb c\nd\n'],
  ['echo -n no-newline', 'no-newline'], ['echo -e "a\\tb"', 'a\tb\n'], ['printf "%s=%03d\\n" a 7 b 42', 'a=007\nb=042\n'],
  // lists, pipes and exit codes
  ['true && echo yes || echo no', 'yes\n'], ['false && echo yes || echo no', 'no\n'], ['false; echo $?', '1\n'], ['nosuch 2>/dev/null; echo $?', '127\n'],
  ['! false; echo $?', '0\n'], ['echo one; echo two', 'one\ntwo\n'], ['yes | head -3', 'y\ny\ny\n'], ['seq 10 | tail -n 2', '9\n10\n'],
  ['seq 3 | tr "\\n" ,', '1,2,3,'], ['echo hello | rev', 'olleh\n'], ['printf "b\\na\\nb\\n" | sort | uniq -c', '      1 a\n      2 b\n'],
  // control flow and functions
  ['if [ 1 -lt 2 ]; then echo less; else echo more; fi', 'less\n'], ['if false; then echo a; elif true; then echo b; fi', 'b\n'],
  ['i=0; while [ $i -lt 3 ]; do i=$((i+1)); done; echo $i', '3\n'], ['i=3; until [ $i -eq 0 ]; do i=$((i-1)); done; echo $i', '0\n'],
  ['for ((i=0;i<3;i++)); do echo $i; done', '0\n1\n2\n'], ['for i in 1 2 3 4 5; do [ $i -eq 3 ] && continue; [ $i -eq 5 ] && break; echo $i; done', '1\n2\n4\n'],
  ['case hello.py in *.txt) echo txt;; *.py) echo python;; esac', 'python\n'], ['f() { echo "hi $1"; return 4; }; f you; echo $?', 'hi you\n4\n'],
  ['g() { local v=inner; echo $v; }; v=outer; g; echo $v', 'inner\nouter\n'], ['[[ abc == a* && 3 -gt 2 ]] && echo match', 'match\n'], ['[[ "a b" =~ ^a\\ ?b$ ]] && echo re', 're\n'],
  ['x=$(seq 3 | wc -l); echo $x', '3\n'], ['{ echo a; echo b; } | wc -l', '2\n'], ['(cd /tmp; pwd); pwd', '/tmp\n/Users/pat\n'],
  ['cat <<EOF\nhello $USER\nEOF', 'hello pat\n'], ["cat <<'EOF'\nhello $USER\nEOF", 'hello $USER\n'],
  // files
  ['cd Documents && ls', 'a.txt  b.txt  c.csv\n'], ['cd Documents; echo *.txt', 'a.txt b.txt\n'], ['echo Documents/*.csv', 'Documents/c.csv\n'],
  ['cd Documents; cat a.txt | grep -n o', '1:one\n2:two\n'], ['cd Documents; grep -c e a.txt b.txt', 'a.txt:2\nb.txt:2\n'], ['cd Documents; grep -v o a.txt', 'three\n'],
  ['cd Documents; wc -l a.txt', '       3 a.txt\n'], ['cd Documents; head -n 1 b.txt; tail -1 b.txt', 'one\nfour\n'], ['cd Documents; cut -d, -f1,3 c.csv', 'x,red\ny,blue\n'],
  ["cd Documents; sed -n '2p' a.txt", 'two\n'], ["cd Documents; sed 's/o/0/g' a.txt", '0ne\ntw0\nthree\n'], ["cd Documents; awk -F, '{print $3, $1}' c.csv", 'red x\nblue y\n'],
  ["cd Documents; awk '{n+=1} END {print n}' a.txt", '3\n'], ['cd Documents; diff a.txt b.txt; echo $?', '< two\n> 2\n> four\n1\n'],
  ['mkdir -p x/y/z && touch x/y/z/f && find x -type f', 'x/y/z/f\n'], ['mkdir d; echo hi > d/f; cp -r d e; cat e/f', 'hi\n'],
  ['echo one > f; echo two >> f; cat f', 'one\ntwo\n'], ['echo a > f; mv f g; ls f 2>/dev/null || cat g', 'a\n'], ['echo x > /tmp/t; cat /tmp/t; ls /tmp', 'x\nt\n'],
  ['cat nope', 'cat: nope: No such file or directory\n'], ['mkdir Desktop', "mkdir: cannot create directory 'Desktop': File exists\n"], ['cd nope', 'cd: no such file or directory: nope\n'],
  ['rm Desktop', "rm: cannot remove 'Desktop': Is a directory\n"], ['ls /', 'bin     dev     System  tmp     Users   usr\n'],
  ['echo \'echo script $1 $#\' > s.sh; chmod +x s.sh; ./s.sh A B; sh s.sh C', 'script A 2\nscript C 1\n'], ['echo "echo piped" | sh', 'piped\n'],
  ['echo \'{"a":{"b":[10,20]}}\' | jq -c .a.b', '[10,20]\n'], ['echo \'{"name":"Pat"}\' | jq -r .name', 'Pat\n'], ['echo aGk= | base64 -d', 'hi'],
  ['alias hi="echo hello"; hi there', 'hello there\n'], ['type cd', 'cd is a shell builtin\n'], ['which ls', '/bin/ls\n'],
  ['read a b; echo "$b-$a"', 'second-first\n', ['first second']]
];
for (const [line, want, answers] of CASES) {
  test('patsh: ' + line.replace(/\n/g, '⏎'), async () => {
    const { run } = shell(null, answers);
    const { out } = await run(line);
    assert.equal(out.replace(/\x1b\[[0-9;]*m/g, ''), want);
  });
}
test('patsh: rm moves to the Trash, rm -P deletes for good; ~ and / are refused', async () => {
  const { run, pfs } = shell();
  await run('touch Desktop/t1 Desktop/t2'); await run('rm Desktop/t1'); await run('rm -P Desktop/t2');
  assert.deepEqual(pfs.trash, ['t1']);
  assert.match((await run('rm -rf ~')).out, /dangerous/); assert.match((await run('rm -rf /')).out, /dangerous/);
  assert.equal(pfs.exists('/Documents/a.txt'), true);
});
test('patsh: syntax errors are reported, not thrown', async () => {
  const { run } = shell();
  assert.match((await run('if true; then echo')).out, /syntax error/);
  assert.equal((await run('echo )')).st, 2);
});
test('patsh: Ctrl+C stops a running command (exit 130) and a loop', async () => {
  const { run, S } = shell();
  const p = run('while true; do sleep 0.05; done'); setTimeout(() => S.interrupt(), 150);
  assert.equal((await p).st, 130);
  const q = run('yes > /dev/null'); setTimeout(() => S.interrupt(), 100);
  assert.equal((await q).st, 130);
});
test('patsh: background jobs with &, jobs and wait', async () => {
  const { run, S } = shell();
  const r = await run('sleep 0.1 &'); assert.match(r.out, /^\[1\] \d+/);
  assert.match((await run('jobs')).out, /\[1\]\+\s+Running\s+sleep 0\.1/);
  await run('wait'); assert.equal(S.reapJobs().length, 1);
});
test('patsh: exit inside a script ends the script, set -e stops at the first failure', async () => {
  const { run } = shell();
  assert.equal((await run('sh -c "echo a; exit 3; echo b"; echo $?')).out, 'a\n3\n');
  assert.equal((await run('sh -e -c "echo a; false; echo b"')).out, 'a\n');
});
test('patsh: sha256sum and md5sum match the real ones', async () => {
  const { run } = shell(); const crypto = require('crypto');
  const t = 'one\ntwo\nthree\n';
  assert.equal((await run('sha256sum Documents/a.txt')).out, crypto.createHash('sha256').update(t).digest('hex') + '  Documents/a.txt\n');
  assert.equal((await run('md5sum Documents/a.txt')).out, crypto.createHash('md5').update(t).digest('hex') + '  Documents/a.txt\n');
});
test('patsh: unfinished input (an open do/then/{/quote/$(/here-document or a trailing |) asks for more lines; finished or wrong input does not', () => {
  const I = PatOS.patsh.incomplete;
  for (const s of ['for i in 1 2 3; do', 'for i in 1; do\n  if [ 1 ]; then', 'echo "abc', 'echo $(ls', 'echo a |', 'echo a &&', 'cat <<EOF\nhi', 'f() {', 'echo a\\', '[[ a == b', 'case x in', 'while true', '(cd /tmp']) assert.equal(I(s), true, JSON.stringify(s));
  for (const s of ['for i in 1; do\n echo a\ndone', 'cat <<EOF\nhi\nEOF', 'if true; then echo a; fi', 'echo )', 'else', 'fi', 'echo done', '', 'echo "a\nb"']) assert.equal(I(s), false, JSON.stringify(s));
});
test('patsh: a pasted multi-line loop runs as one command', async () => {
  const { run } = shell();
  const { out } = await run('for i in 1 2 3 4 5; do\n  if [ "$i" -eq 3 ]; then\n    echo "Found the magic number: $i"\n  else\n    echo "Checking $i..."\n  fi\ndone');
  assert.equal(out, 'Checking 1...\nChecking 2...\nFound the magic number: 3\nChecking 4...\nChecking 5...\n');
});
