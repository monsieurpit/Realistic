# PatOS Terminal (4.3)

The Terminal is a real terminal emulator ([xterm.js](https://xtermjs.org), `vendor/xterm/`, MIT) running **patsh 2**, PatOS's
own shell. It behaves like bash or zsh for everyday use. It works on every device, offline, and never leaves the browser.

| File | What it does |
| --- | --- |
| `js/term/shell.js` | The shell engine, `PatOS.patsh`. It parses, expands, runs pipelines, redirects, control flow, functions, jobs and Ctrl+C, and presents PatOS's files as a Unix file system. It has no DOM, so it also runs under Node. |
| `js/term/coreutils.js` | The commands, `PatOS.patshCommands`: `{ run(ctx), usage, desc, cat }` each. |
| `js/apps/terminal.js` | The window: xterm.js panes, the line editor, tabs and splits, themes, settings. |
| `vendor/xterm/xterm.js` | xterm.js 6 with the fit add-on and its CSS. It's loaded the first time a Terminal opens, and is built into the single-file PatOS (`<script type="patos/term">`). |

All three files load only when the Terminal is first opened (`scripts/appmeta.js` marks them lazy), so PatOS doesn't start
any slower.

## The shell

**Words and quotes**
- `'…'` is literal and `"…"` expands `$`. Use `\` to escape a character, and `#` starts a comment.

**Expansions**, in bash's order:
1. **Braces:** `{a,b}` and `{1..10}` (also `{01..12}` and `{a..e}`).
2. **Home:** `~` is your home folder.
3. **Parameters:**
   - plain: `$VAR`, `${VAR}`;
   - defaults: `${VAR:-x}`, `${VAR:=x}`, `${VAR:+x}`, `${VAR:?msg}`;
   - length: `${#VAR}`;
   - trimming: `${VAR#p}`, `${VAR##p}`, `${VAR%p}`, `${VAR%%p}`;
   - replacing: `${VAR/a/b}`, `${VAR//a/b}`;
   - slicing: `${VAR:1:3}`;
   - special: `$?`, `$#`, `$@`, `$*`, `$0`–`$9`, `$$`, `$!`, `$RANDOM`.
4. **Commands and arithmetic:** `$(…)`, backticks, and `$((…))`, which also supports `i++` and `x+=2`.
5. **Splitting and globs:** unquoted results are split on spaces, then globbed: `*`, `?`, `[abc]` and `**` for any depth.

**Lists and pipes**
- `;`, `&` (background), `&&`, `||`, newlines, and `!` to negate.
- Pipes are real streams. `yes | head -3` ends because `head` closes its input, and `yes` gets a broken pipe (exit 141).

**Redirects:** `>`, `>>`, `<`, `2>`, `2>>`, `2>&1`, `>&2`, `&>`, here-documents `<<EOF` and `<<-EOF`, with `<<'EOF'` for no
expansion. `/dev/null`, `/dev/stdout` and `/dev/stderr` work.

**Compound commands:** `if`/`elif`/`else`/`fi`, `while`, `until`, `for x in …`, `for ((i=0;i<n;i++))`, `case … esac`,
`{ …; }`, `( … )` (a subshell: `cd` inside doesn't change the outside), `name() { …; }` and `function name { … }`, `local`,
`return`, `break n`, `continue n`.

**Built-ins:** `cd` (`cd -`), `pwd`, `echo` (`-n -e`), `printf`, `read` (`-p -s -r`), `export`, `unset`, `local`,
`set` (`-e`, `-x`, `--`), `shift`, `source`/`.`, `eval`, `exit`, `return`, `alias`, `unalias`, `type`, `which`, `command`,
`test`/`[`/`[[` (with `==` patterns and `=~` regular expressions), `true`, `false`, `:`, `jobs`, `fg`, `bg`, `wait`, `history`.

**Exit codes:** 0 means success, 1 an error, 2 bad usage, 126 or 127 a command that wasn't found, 130 Ctrl+C, 141 a broken pipe.

**Scripts**
- Run them with `sh file.sh`, `bash file.sh`, `./file.sh` (after `chmod +x`), or `curl … | sh`.
- `#!/usr/bin/env python3` and `#!/usr/bin/env node` scripts run with Python and JavaScript.
- `~/.patshrc` runs when a shell starts.

**Jobs:** `cmd &` prints `[1] pid`; `jobs`, `fg %1`, `kill %1` and `wait` work, and finished jobs are announced at the
next prompt.

## Files
| Unix path | What it is |
| --- | --- |
| `/Users/<you>` (`~`) | Your PatOS files: Desktop, Documents, Downloads… |
| `/System` | PatOS's system folder. It's read-only without `sudo`, under PatOS's own protection rules. |
| `/tmp` | Files in memory, gone when PatOS restarts |
| `/bin`, `/usr/bin` | The commands (read-only) |
| `/usr/local/bin` | Your own programs (`~/.local/bin`), which run by name |
| `/dev/null`, `/dev/zero`, `/dev/random` | The usual |

- Dot files are real files; Piles hides them.
- `rm` moves things to the Trash, so they can be restored. `rm -P` deletes for good.
- `rm -rf ~` and `rm -rf /` are refused.
- `chmod` keeps a mode on the file, and `x` decides what runs as `./name`.

## Commands
Every command has a `man` page (`man ls`), and `help` lists them by group.
- **Files:** `ls -1aAlhRtrSdF`, `cp -rnv`, `mv -nv`, `rm -rfiPv`, `mkdir -pv`, `rmdir`, `touch`, `ln -s` (it makes a copy),
  `tree -a -L -d`, `find` (`-name -iname -path -type -maxdepth -mindepth -size -newer -mtime -empty -delete -exec … {} \;`),
  `du -sh -d`, `stat`, `file`, `chmod` (octal and `u+x`), `basename`, `dirname`, `realpath`.
- **Text:** `cat -nbsA`, `tac`, `head -n -c`, `tail -n +N -f`, `grep -iEFvnclLowrRHhqx -A -B -C -m`, `egrep`, `fgrep`,
  `wc -lwcm`, `sort -nrufhV -k -t -o`, `uniq -cdui`, `cut -d -f -c`, `tr -ds` (with `[:upper:]` classes),
  `sed` (`s///gip`, `d`, `p`, `q`, `a`, `i`, `c`, `y`, `=`, line numbers, `/re/` and ranges, `-n -i -E`),
  `awk` (patterns, `BEGIN`/`END`, `$1…$NF`, `NR`, `NF`, `-F`, `-v`, `print`, `printf`), `rev`, `seq`, `tee -a`, `nl`,
  `paste`, `diff -u -q`, `cmp`, `xargs -n -I`, `base64 -d`, `sha256sum`, `sha1sum`, `sha512sum`, `md5sum`, `expr`, `jq -r -c`.
- **System:** `date +FMT -u -I`, `cal`, `sleep`, `yes`, `env`, `printenv`, `whoami`, `id`, `hostname`, `uname -a`, `uptime`,
  `clear`, `time`, `watch -n`, `df -h`, `free -h`.
- **PatOS:** `open` (files, folders, apps, web addresses, `-a App`), `apps`, `calc`, `theme`, `wallpaper`, `neofetch`,
  `cowsay`, `fortune`, `matrix`, `errors`, `todo`, `weather`.
- **Root:** `sudo` asks for your login password on the line and remembers it for 5 minutes. With it come `reboot`,
  `shutdown`, `dmesg`, `nvram`, `csrutil`, plus `ps`, `top`, `kill` and `killall` on PatOS's real processes. `kill %n` stops
  a job of this shell.
- **Programs:**
  - `python` and `python3` run real Python (Pyodide), with `input()` answered on the line.
  - `node` runs JavaScript in a locked-down worker. It isn't Node.js: there's no `require` and no npm.
  - `sh`, `bash` and `zsh` run shell scripts.
- **Internet:**
  - `curl` supports `-fsSLIi`, `-o`, `-O`, `-X`, `-H` and `-d`; `wget` supports `-q`, `-O` and `-P`; `ping` measures HTTP timing.
  - Sites that allow downloads from web pages (CORS) are reached straight from your device.
  - Other sites go through PatOS's server only once it has a download relay (later in 4.3); until then the command says why.

## The window
**Editing**, like zsh:
- Moving: ←/→, Home/End, Ctrl+A/E, and Alt+←/→ by word.
- Deleting: Ctrl+K, Ctrl+U and Ctrl+W.
- History: ↑/↓, Ctrl+R to search it, and `!!`, `!n`, `!-n`.
- Suggestions: grey suggestions from history, taken with → or End.
- Completion: Tab completes commands, files, folders and `$VARIABLES`; a second Tab lists the choices.

**Colors**
- While you type, a known command is green and an unknown one red. Strings are yellow and flags cyan.
- The `%` turns red when the last command failed.

**Keys**
- Ctrl+C stops what runs, Ctrl+D closes an empty shell, and Ctrl+L clears.
- Pasting several lines runs them one after another. Text you type while a command runs is kept until it ends.

**Programs that ask** (`read`, `sudo`'s `Password:`, Python's `input()`) are answered on the line. Secrets aren't shown.

**Tabs and splits**
- Alt+T opens a new tab, Alt+W closes the pane, Alt+D splits side by side, Alt+Shift+D splits top and bottom, and
  Alt+[ / Alt+] move between panes.
- Dividers can be dragged.
- Each pane is its own shell, and a split starts in the same folder.

**View menu:** themes (PatOS Dark, PatOS Light, Solarized Dark and Light, Dracula, Nord, Matrix), a Liquid Glass background,
cursor style, and size (Ctrl +/−/0).

**Saved between sessions:** history (1,000 commands), variables you set or `export`, aliases, and the look.

## For tests and automation
`win.terminal.run(command, { input: ['answers'] })` types a command into the active pane and resolves to its output, without
colors. `win.terminal.complete(text)` is Tab completion, and `win.terminal.text()` is everything on screen.
`win._term.split('row')`, `.newTab()` and `.closeActive()` drive the window.

Tests:
- `test/unit/patsh.test.js` runs about 85 command lines against an in-memory file system, with bash's output and exit codes.
- `test/browser/utilities.test.js`, `terminal-kill.test.js`, `firmware.test.js` and `security.test.js` drive the real window.

## Coming next in 4.3
- `nano` and `vi`, `less`, and a live `top`.
- `git` for PatOS folders, and `pkg` for packages.
- Pat in the Terminal: `pat explain`, and `# describe what you want`.
- A download relay for `curl` and `wget`.
- `linux`: a real Linux (v86, Alpine) inside the same window. The plan is in the 4.3 roadmap.
