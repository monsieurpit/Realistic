#!/bin/sh
# Pat Intelligence (PatOS 4.2): sets up this Mac to run Pat's model for the PatOS website. Run from the PatOS folder:
#   sh pat-intelligence/install.sh [path to a llama.cpp build folder, e.g. ~/Downloads/llama-b12426]
# What it does (everything goes in ~/Documents/Projects/PatIntelligence.nosync, nothing is installed system-wide):
#   1. Node.js 22.18 or newer (its own copy), to run pat-intelligence/server.ts (TypeScript, run directly since 4.5), and
#      esbuild (to bundle the human persona's conversation engine, personas/human/nexus) when the PatOS folder has none
#   2. llama.cpp (the folder you give, or the latest macOS arm64 release)
#   3. the models: Ministral 3 8B (Q4_K_M, 5.2 GB) and bge-m3 (0.6 GB), then pat-intelligence-v1 made from Ministral
#   4. config.json: the PatOS server address and a new secret key (put the same key in Railway as PAT_AGENT_KEY)
#   5. PatOS Data (5.0.3): macdb/agent.js keeps PatOS's database in iCloud Drive › PatOS Data (same key, kept running)
#   6. it starts when you log in: a LaunchAgent, or (when ~/Library/LaunchAgents cannot be written, on a standard account)
#      a small "Pat Intelligence" app in your Login Items. Either way it loads the model only when someone talks to Pat
set -e
REPO="$(cd "$(dirname "$0")/.." && pwd)"
H="${PAT_HOME:-$HOME/Documents/Projects/PatIntelligence.nosync}"  # (".nosync": iCloud never uploads or removes it)
RELAY="${PAT_RELAY:-https://realistic-production.up.railway.app}"
mkdir -p "$H/models" "$H/llama"
echo "Pat Intelligence → $H"

# 1. Node.js (22.18 or newer: it runs TypeScript itself)
if [ -x "$H/node/bin/node" ] && ! "$H/node/bin/node" -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=18)?0:1)'; then
  echo "· Node.js is older than 22.18: replacing it"; rm -rf "$H/node"
fi
if [ ! -x "$H/node/bin/node" ]; then
  echo "· Node.js"
  V=$(curl -fsSL https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt | grep -oE "node-v22[0-9.]+-darwin-arm64.tar.gz" | head -1)
  curl -fsSL -o "$H/node.tgz" "https://nodejs.org/dist/latest-v22.x/$V"
  curl -fsSL https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt | grep " $V\$" | sed "s|$V|$H/node.tgz|" | shasum -a 256 -c -
  mkdir -p "$H/node" && tar xzf "$H/node.tgz" -C "$H/node" --strip-components 1 && rm "$H/node.tgz"
fi

# esbuild, for the human persona's engine (4.5): PatOS's own if it is installed, otherwise a copy here
if [ ! -d "$REPO/node_modules/esbuild" ] && [ ! -d "$H/npm/node_modules/esbuild" ]; then
  echo "· esbuild"
  mkdir -p "$H/npm" && echo '{"private":true}' > "$H/npm/package.json"
  PATH="$H/node/bin:$PATH" "$H/node/bin/npm" install --prefix "$H/npm" --no-audit --no-fund --silent esbuild@0.28.2
fi

# 2. llama.cpp
if [ ! -x "$H/llama/llama-server" ]; then
  if [ -n "$1" ] && [ -x "$1/llama-server" ]; then echo "· llama.cpp from $1"; cp -R "$1/." "$H/llama/"
  else
    echo "· llama.cpp (latest release)"
    URL=$(curl -fsSL https://api.github.com/repos/ggml-org/llama.cpp/releases/latest | grep -oE '"browser_download_url": *"[^"]*bin-macos-arm64[^"]*\.(zip|tar\.gz)"' | head -1 | sed 's/.*"\(http[^"]*\)"/\1/')
    curl -fsSL -o "$H/llama.pkg" "$URL"; T=$(mktemp -d)
    case "$URL" in *.zip) unzip -q "$H/llama.pkg" -d "$T";; *) tar xzf "$H/llama.pkg" -C "$T";; esac
    cp -R "$(dirname "$(find "$T" -name llama-server -type f | head -1)")/." "$H/llama/"; rm -rf "$T" "$H/llama.pkg"
  fi
  xattr -dr com.apple.quarantine "$H/llama" 2>/dev/null || true
fi
"$H/llama/llama-server" --version 2>&1 | head -1

# 3. the models
HF=https://huggingface.co
[ -f "$H/models/Ministral-3-8B-Instruct-2512-Q4_K_M.gguf" ] || { echo "· Ministral 3 8B (5.2 GB)"; curl -fL --progress-bar -o "$H/models/Ministral-3-8B-Instruct-2512-Q4_K_M.gguf" "$HF/mistralai/Ministral-3-8B-Instruct-2512-GGUF/resolve/main/Ministral-3-8B-Instruct-2512-Q4_K_M.gguf"; }
[ -f "$H/models/bge-m3-q8_0.gguf" ] || { echo "· bge-m3 (0.6 GB)"; curl -fL --progress-bar -o "$H/models/bge-m3-q8_0.gguf" "$HF/ggml-org/bge-m3-Q8_0-GGUF/resolve/main/bge-m3-q8_0.gguf"; }
if [ ! -f "$H/models/pat-intelligence-v1.gguf" ]; then
  [ -x "$H/venv/bin/gguf-new-metadata" ] || { python3 -m venv "$H/venv" && "$H/venv/bin/pip" install -q --disable-pip-version-check gguf; }
  PAT_HOME="$H" sh "$REPO/pat-intelligence/model/create-model.sh"
fi

# 3a. Félix's dictionaries (4.5): every form of every French and English word, for his spelling check
[ -f "$REPO/pat-intelligence/data/words-fr.txt" ] || "$H/node/bin/node" "$REPO/pat-intelligence/scripts/build-dictionaries.ts" || echo "  (skipped: run npm install in the PatOS folder, then this again)"

# 3b. PitCode (its own checker: Pat checks the PitCode he writes before it's trusted)
if [ ! -f "$H/sources/PitCode/release/pitcode-cli.js" ]; then
  echo "· PitCode (for checking the code Pat writes)"; mkdir -p "$H/sources/PitCode"
  curl -fsSL https://codeload.github.com/monsieurpit/PitCode/tar.gz/refs/heads/main | tar xz -C "$H/sources/PitCode" --strip-components 1 || echo "  (skipped: PitCode answers just won't be checked)"
fi

# 4. config.json and the relay key. The key lives in the macOS Keychain (service "Pat Intelligence", account "relay-key"):
#    an existing one (Keychain, or an older config.json) is always kept; a new one is made only when there is none at all.
#    The service moves a key it finds in config.json to the Keychain itself (pat-intelligence/secrets.ts).
KEY=$(security find-generic-password -s "Pat Intelligence" -a relay-key -w 2>/dev/null || true)
[ -n "$KEY" ] || KEY=$(sed -n 's/.*"key": *"\([^"]*\)".*/\1/p' "$H/config.json" 2>/dev/null || true)
if [ -z "$KEY" ]; then
  KEY=$(LC_ALL=C tr -dc 'A-Za-z0-9' < /dev/urandom | head -c 40)
  security add-generic-password -s "Pat Intelligence" -a relay-key -w "$KEY" -U 2>/dev/null || echo "  (the Keychain could not be used: the key goes in config.json)"
fi
if [ ! -f "$H/config.json" ]; then
  if security find-generic-password -s "Pat Intelligence" -a relay-key -w >/dev/null 2>&1; then printf '{\n  "relay": "%s",\n  "idleSeconds": 60\n}\n' "$RELAY" > "$H/config.json"
  else printf '{\n  "relay": "%s",\n  "key": "%s",\n  "idleSeconds": 60\n}\n' "$RELAY" "$KEY" > "$H/config.json"; fi
  chmod 600 "$H/config.json"
fi

# 5. start at login
# A keep-alive script: runs the service and starts it again if it ever stops (one copy at a time)
mkdir -p "$H/logs"
cat > "$H/run.sh" <<RUN
#!/bin/sh
# Pat Intelligence: keeps pat-intelligence/server.ts running (made by install.sh)
pgrep -f "pat-intelligence/server.(js|ts)" >/dev/null && exit 0
export PAT_HOME="$H"
while true; do
  "$H/node/bin/node" "$REPO/pat-intelligence/server.ts" >> "$H/logs/pat-intelligence.log" 2>&1
  sleep 5
done
RUN
chmod +x "$H/run.sh"
# PatOS Data (5.0.3): the database on this Mac, kept running the same way (its own script: run.sh stops at once when Pat runs)
cat > "$H/run-data.sh" <<RUN
#!/bin/sh
# PatOS Data: keeps macdb/agent.js running (made by install.sh). Its folder: iCloud Drive › PatOS Data
pgrep -f "macdb/agent.js" >/dev/null && exit 0
export PAT_HOME="$H"
while true; do
  "$H/node/bin/node" "$REPO/macdb/agent.js" >> "$H/logs/patos-data.log" 2>&1
  sleep 5
done
RUN
chmod +x "$H/run-data.sh"
PL="$HOME/Library/LaunchAgents/ca.patos.pat-intelligence.plist"
if mkdir -p "$HOME/Library/LaunchAgents" 2>/dev/null && [ -w "$HOME/Library/LaunchAgents" ]; then
  # a LaunchAgent, when this account may write its LaunchAgents folder
  cat > "$PL" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>ca.patos.pat-intelligence</string>
  <key>ProgramArguments</key><array><string>$H/node/bin/node</string><string>$REPO/pat-intelligence/server.ts</string></array>
  <key>EnvironmentVariables</key><dict><key>PAT_HOME</key><string>$H</string></dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ProcessType</key><string>Interactive</string>
  <key>StandardOutPath</key><string>$H/logs/pat-intelligence.log</string>
  <key>StandardErrorPath</key><string>$H/logs/pat-intelligence.log</string>
</dict></plist>
PLIST
  launchctl bootout "gui/$(id -u)" "$PL" 2>/dev/null || true
  launchctl bootstrap "gui/$(id -u)" "$PL"
  PD="$HOME/Library/LaunchAgents/ca.patos.patos-data.plist"
  cat > "$PD" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>ca.patos.patos-data</string>
  <key>ProgramArguments</key><array><string>$H/node/bin/node</string><string>$REPO/macdb/agent.js</string></array>
  <key>EnvironmentVariables</key><dict><key>PAT_HOME</key><string>$H</string></dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ProcessType</key><string>Interactive</string>
  <key>StandardOutPath</key><string>$H/logs/patos-data.log</string>
  <key>StandardErrorPath</key><string>$H/logs/patos-data.log</string>
</dict></plist>
PLIST
  launchctl bootout "gui/$(id -u)" "$PD" 2>/dev/null || true
  launchctl bootstrap "gui/$(id -u)" "$PD"
else
  # the LaunchAgents folder can't be written (it belongs to another account, and this one isn't an administrator):
  # a small "Pat Intelligence" app that starts run.sh silently, added to this account's Login Items
  # It lives in ~/Applications, not next to run.sh: ~/Documents can be an iCloud (File Provider) folder that isn't
  # ready yet at login, and a login item inside it then silently never starts. It waits up to 10 min for run.sh.
  mkdir -p "$HOME/Applications"; APP="$HOME/Applications/Pat Intelligence.app"
  rm -rf "$APP" "$H/Pat Intelligence.app"
  osacompile -o "$APP" -e "do shell script \"for i in \$(seq 120); do [ -x '$H/run.sh' ] && break; sleep 5; done; nohup '$H/run.sh' >/dev/null 2>&1 & nohup '$H/run-data.sh' >/dev/null 2>&1 &\"" >/dev/null
  /usr/libexec/PlistBuddy -c "Add :LSUIElement bool true" "$APP/Contents/Info.plist" 2>/dev/null || true
  xattr -cr "$APP" 2>/dev/null; codesign --force --deep -s - "$APP" 2>/dev/null || true
  osascript -e 'tell application "System Events" to if exists login item "Pat Intelligence" then delete login item "Pat Intelligence"' >/dev/null 2>&1 || true
  if osascript -e "tell application \"System Events\" to if not (exists login item \"Pat Intelligence\") then make login item at end with properties {path:\"$APP\", hidden:true}" >/dev/null 2>&1; then
    echo "· Added to Login Items (System Settings › General › Login Items): it starts when you log in."
  else
    echo "· Couldn't add it to Login Items by itself. Add it once: System Settings › General › Login Items › + › $APP"
  fi
  nohup "$H/run.sh" >/dev/null 2>&1 &
  nohup "$H/run-data.sh" >/dev/null 2>&1 &
fi
sleep 3
echo
echo "Pat Intelligence is running (it loads the model only when someone talks to Pat)."
echo "Last step, on Railway › your PatOS service › Variables, add:"
echo "  PAT_AGENT_KEY = $KEY"
echo "PatOS Data: iCloud Drive › PatOS Data (log: $H/logs/patos-data.log)"
echo "Logs: $H/logs/pat-intelligence.log · Test on this Mac: curl -s http://127.0.0.1:11435/status"
