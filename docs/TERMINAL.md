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

## Linux (`linux`)
`linux` gives the pane a real Linux shell: Alpine Linux 3.21 for x86 (32-bit), booted by
[v86](https://github.com/copy/v86) (BSD-2-Clause) in the browser. The kernel is a real Linux 6.12, and so are bash and
BusyBox. `exit` (or Ctrl+D) comes back to patsh, and Linux keeps running, so `linux` again is instant.

**Commands**
- `linux --stop` turns Linux off; its files stay on the device.
- `linux --reset` erases what you made or installed in Linux (it asks first).
- `linux --status` says whether it's running, and how many tabs use it.
- `linux --mem N` sets the memory for the next start (128–1024 MB, 256 by default).

**How it works**
| File | What it does |
| --- | --- |
| `js/term/linux.js` | `PatOS.patosLinux`, loaded the first time `linux` runs. It starts v86, decodes its serial line (UTF-8) into the pane, and sends every key to Linux while it has the pane. That's the Terminal's raw mode (`io.raw`/`io.unraw`), so Ctrl+C, Tab and arrows work inside Linux. |
| `vendor/v86/` | `libv86.js`, `v86.wasm`, and the SeaBIOS/VGABIOS firmware (LGPL-3.0) |
| `linux/image/` | Made by `python3 linux/build-image.py`: the kernel (`vmlinuz`, Alpine's linux-virt), a tiny first stage (`initramfs.img`: busybox-static and the 9p modules), and the root file system as v86's `fs.json` plus `flat/` (one file per content hash, fetched only when Linux reads it). `SOURCES.txt` lists the Alpine packages, for their licenses. |

**Starting up**
- The first stage mounts the root file system that v86 shares over virtio-9p and hands over to `/sbin/patos-init`.
- `patos-init` keeps a bash on the serial line. It tells PatOS when the shell is ready, and when it exits, with escape sequences PatOS watches for (`OSC 777;patos-linux;…`).
- The terminal's size reaches Linux on the kernel command line at the first start (`patos.size=COLSxROWS`). After that, PatOS sends it as one line, which isn't echoed, each time `linux` comes back.

**Downloads:** the first start downloads about 10 MB from PatOS's own server (the kernel, the first stage, and the files Linux reads while starting). The service worker keeps them (`patos-data-linux`), so later starts work offline. It boots in a few seconds on a recent computer.

**Who:** everyone. Everything runs on the device; no server runs Linux.

**The internet (signed-in accounts):** Linux gets a network card (virtio-net, `192.168.86.100`, set by `patos-init`). Its
connections go to PatOS's server over one WebSocket (the Wisp protocol), and `linux-net.js` opens the real ones:
- `POST /api/linux/ticket` with the Firebase ID token gives a ticket (24 h); `wss://…/api/linux/wisp?ticket=…` is the relay.
- TCP only, to public addresses only (private, loopback, link-local, CGNAT and cloud-metadata ranges are refused, after
  name resolution too), on `LINUX_NET_PORTS` (80,443 by default).
- Limits: `LINUX_NET_USER_MB` per account per day (150), `LINUX_NET_DAILY_MB` for everyone (500), 24 connections at once.
  `LINUX_NET_OFF=1` turns it off. Nothing is logged; https stays encrypted end to end.
- DNS never reaches the server: v86 answers it in the browser with DNS over HTTPS (Cloudflare).
- Without an account (or the server), Linux says why and works offline. Signing in later: `linux --stop`, then `linux`.

**Several tabs:** up to four Terminal tabs can each have a Linux shell at the same time, all in the same Linux. The Linux
machine has four serial lines (ttyS0 to ttyS3), and `patos-init` keeps a shell ready on each. Closing a tab lets its line
go: its shell keeps running, and the next `linux` picks it up where it was (Ctrl+L redraws its prompt).

**For now**
- Linux's files stay on the device: the changed ones are saved in IndexedDB (`patos-linux`) when a shell comes back to PatOS, every minute, when PatOS goes to the background and before `linux --stop`. `linux --reset` erases them.
- It's 32-bit x86, so x86-64 programs downloaded from the internet won't run. Programs from Alpine's packages, or compiled inside, will.

Test: `test/browser/linux.test.js` (boot, real commands, Ctrl+C, exit and back, files kept across a full restart and erased by `--reset`, two tabs at once, a closed tab letting its line go; with `LINUX_NET_E2E=1`, `wget`, `apk add curl` and https through the relay) and `test/unit/linux-net.test.js` (tickets, private addresses and ports refused, the off switch).

## Local AI in Linux (`ollama`, `llama-cli`, `llama-server`)
Linux can't run llama.cpp fast itself (it's an emulated 32-bit PC), so PatOS runs it next to Linux: `js/term/llm.js` (lazy,
`PatOS.patosLLM`) uses wllama (`vendor/wllama`, llama.cpp built for WebAssembly, MIT) and answers Ollama's and OpenAI's API.
Linux reaches it at `http://192.168.86.1:11434` (`patos` and `ollama` in /etc/hosts; `OLLAMA_HOST` and `OPENAI_BASE_URL` are
set): `js/term/linux.js` answers connections to 192.168.86.1 itself, so this works without an account or internet for Linux.
- In Linux: `ollama run|pull|list|ps|rm|show`, `llama-cli -m <model> -p "…"` (or `-hf <user>/<repo>`), `llama-server`
  (already running), and anything that speaks those APIs (curl, Python's `openai`). Script: `linux/ollama.sh` (bash `/dev/tcp`).
- Models: `smollm2:135m|360m|1.7b`, `qwen2.5:0.5b|1.5b`, `qwen2.5-coder:0.5b`, `qwen3:0.6b|1.7b`, `llama3.2:1b|3b`, `gemma3:1b`,
  any `hf.co/<user>/<repo>[:quant]` or `https://…/*.gguf`, and `pat` (Pat Intelligence, when it's on). Downloaded by the
  browser straight from Hugging Face into its storage (OPFS); too big for the device's memory → refused with a reason.
- Test: `LINUX_AI_E2E=1` in `test/browser/linux.test.js` (downloads a 145 MB model).

## More in Linux
- `apt`/`apt-get` pass the usual commands to `apk`; `sudo` runs the command (you're root). `linux --net` says whether the
  internet works and why not.
- The network: PatOS manages the relay's WebSocket itself. When it drops, connections in progress end at once (programs get an
  error instead of hanging) and it reconnects with a fresh ticket. The relay pauses a site when the browser reads slower
  (backpressure), so big downloads never pile up in the server's memory.
- Saving: only the files changed since the last save are written (IndexedDB 'data', one entry per file, plus 'state' for
  the files' details), so a 300 MB `apk add` is saved once.

## `sudo hack`
`js/term/hack.js` (lazy, `PatOS.patshHack`): an animation of about 3½ minutes (scans, GATT reads, a port scan, payloads,
warnings, a second Terminal window cracking a token over a matrix rain, then a HACKED screen). Everything in it is made up
and nothing touches a network; the legal notice says so. Needs root (`sudo`). Test: `test/browser/terminal-hack.test.js`.

## `sudo hack find` (Operation Northern Trace)
`js/term/forensics.js` (lazy, `PatOS.patshForensics`): a ~12-minute (at most 12.2) digital-forensics walkthrough of a
fictional case (an email sent at 13:51 from Louka's school account to the mathematics teacher while Louka's Chromebook was
asleep), in 12 phases: console, subsystems, connecting to Louka's Chromebook then to his Outlook account (read-only), the
Chromebook's evidence, the Outlook archive, the audit log (650+ records in passes), token metadata, device fingerprints
(→ a second, unenrolled Chromebook; its owner is never identified), network metadata (→ a fictional IP on a mobile carrier),
timeline, correlation, the report, and a stylized map of northern Québec City showing the serving cell site and its coverage
(a mobile address leads to an antenna's area, never to a person or a house). A status bar (phase, records, live elapsed time) stays at the
bottom with a scroll region; a second Terminal window runs a small local bytecode interpreter over the fictional case records
and continuously prints its binary opcodes, decoded operations and record hashes. It performs no external I/O; Ctrl+C stops
it and gives the Terminal back.
- `makeCase(seed)` builds the case as plain data: the story is fixed, every identifier is generated; IPs only from the
  documentation ranges (RFC 5737), hosts in `.example`, tokens `DUMMY-xxxx-****-xxxx`, no message body anywhere.
- `play(io, {speed, signal})` paces it (quick lines and analysis pauses are scaled apart: `paceShort`, `paceLong`).
- It never uses the network, storage or devices; a discreet line says it's a fictional local training case.
- Tests: `test/unit/forensics.test.js` (story, nothing real, map marker inside the drawing, 10-12 min scheduled, Ctrl+C) and
  `test/browser/terminal-forensics.test.js` (real Terminal, end screen, no network request traced to it, Ctrl+C).

## Editors and the pager (`nano`, `vi`, `less`)
`js/term/editors.js` (lazy, `PatOS.patshEditors`) has three full-screen programs. They take the pane through the raw mode
(`io.raw(keys, onClose, onResize)`), draw on the alternate screen, and read and write through patsh's file system.
- `nano [+LINE] file`: ^O write out, ^S save, ^X exit (asks to save), ^K/^U cut and paste lines, ^W search, ^\ replace,
  ^_ go to line, ^C position, ^G help, M-U/M-E undo and redo.
- `vi`/`vim [+LINE] file`: normal mode (hjkl, w b e, 0 ^ $, gg G, counts, x X r ~ J, dd yy p P, d/c/y + a motion, u ^R,
  / ? n N *, ^F ^B ^D ^U), insert and replace modes, and `:w :q :q! :wq :x :N :e :set nu :s/a/b/g :%s/a/b/g`.
- `less`/`more [-N] [file]`: space/b, j/k, d/u, g/G, /pattern ?pattern n N, q. In a pipe with no terminal it copies like cat.

Test: `test/browser/terminal-editors.test.js`.

## Coming next in 4.3
- a live `top`.
- `git` for PatOS folders, and `pkg` for packages.
- Pat in the Terminal: `pat explain`, and `# describe what you want`.
- A download relay for `curl` and `wget`.
