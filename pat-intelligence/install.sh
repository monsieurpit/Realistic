#!/bin/sh
# Pat Intelligence (PatOS 4.2): sets up this Mac to run Pat's model for the PatOS website. Run from the PatOS folder:
#   sh pat-intelligence/install.sh [path to a llama.cpp build folder, e.g. ~/Downloads/llama-b12426]
# What it does (everything goes in ~/Documents/Projects/PatIntelligence.nosync, nothing is installed system-wide):
#   1. Node.js 22 (its own copy), to run pat-intelligence/server.js
#   2. llama.cpp (the folder you give, or the latest macOS arm64 release)
#   3. the models: Ministral 3 8B (Q4_K_M, 5.2 GB) and bge-m3 (0.6 GB), then pat-intelligence-v1 made from Ministral
#   4. config.json: the PatOS server address and a new secret key (put the same key in Railway as PAT_AGENT_KEY)
#   5. a LaunchAgent, so Pat Intelligence starts when you log in (it loads the model only when someone talks to Pat)
set -e
REPO="$(cd "$(dirname "$0")/.." && pwd)"
H="${PAT_HOME:-$HOME/Documents/Projects/PatIntelligence.nosync}"  # (".nosync": iCloud never uploads or removes it)
RELAY="${PAT_RELAY:-https://realistic-production.up.railway.app}"
mkdir -p "$H/models" "$H/llama"
echo "Pat Intelligence → $H"

# 1. Node.js
if [ ! -x "$H/node/bin/node" ]; then
  echo "· Node.js"
  V=$(curl -fsSL https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt | grep -oE "node-v22[0-9.]+-darwin-arm64.tar.gz" | head -1)
  curl -fsSL -o "$H/node.tgz" "https://nodejs.org/dist/latest-v22.x/$V"
  curl -fsSL https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt | grep " $V\$" | sed "s|$V|$H/node.tgz|" | shasum -a 256 -c -
  mkdir -p "$H/node" && tar xzf "$H/node.tgz" -C "$H/node" --strip-components 1 && rm "$H/node.tgz"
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

# 4. config.json (an existing key is kept)
if [ ! -f "$H/config.json" ] || ! grep -q '"key"' "$H/config.json"; then
  KEY=$(LC_ALL=C tr -dc 'A-Za-z0-9' < /dev/urandom | head -c 40)
  printf '{\n  "relay": "%s",\n  "key": "%s",\n  "idleSeconds": 60\n}\n' "$RELAY" "$KEY" > "$H/config.json"; chmod 600 "$H/config.json"
fi
KEY=$(sed -n 's/.*"key": *"\([^"]*\)".*/\1/p' "$H/config.json")

# 5. start at login
PL="$HOME/Library/LaunchAgents/ca.patos.pat-intelligence.plist"
mkdir -p "$HOME/Library/LaunchAgents" "$H/logs"
cat > "$PL" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>ca.patos.pat-intelligence</string>
  <key>ProgramArguments</key><array><string>$H/node/bin/node</string><string>$REPO/pat-intelligence/server.js</string></array>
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
echo
echo "Pat Intelligence is running (it loads the model only when someone talks to Pat)."
echo "Last step, on Railway › your PatOS service › Variables, add:"
echo "  PAT_AGENT_KEY = $KEY"
echo "Logs: $H/logs/pat-intelligence.log · Test on this Mac: curl -s http://127.0.0.1:11435/status"
