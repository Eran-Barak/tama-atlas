#!/usr/bin/env bash
# Gets a fresh workspace ready to build and test Tama Atlas: Node 22.13 or newer for the tools and the local
# test server (it uses Node's built-in SQLite), and Python Playwright with Chromium for the browser checks
# (AGENTS.md, section 4). Google Antigravity's remote agents run it at the start of every conversation through
# .agents/environment.json; GitHub Copilot's cloud agent gets the same from .github/workflows/copilot-setup-steps.yml.
# Anywhere else: bash tools/agent-setup.sh
#
# It publishes nothing and changes nothing in the repository. It also never fails, so it can't stop a session
# from starting: whatever it could not install is named in the last line, with the checks that can't run here.

set -u
cd "$(dirname "$0")/.." 2>/dev/null || exit 0

say() { printf '[agent-setup] %s\n' "$*"; }
missing=()

# Root, or sudo without a password, can install system-wide. Otherwise Node goes under $HOME/.local.
as_root=()
can_root=no
if [ "$(id -u)" -eq 0 ]; then
  can_root=yes
elif command -v sudo >/dev/null 2>&1 && sudo -n true 2>/dev/null; then
  can_root=yes
  as_root=(sudo -n)
fi
limit=()
command -v timeout >/dev/null 2>&1 && limit=(timeout 1200)

fetch() { # fetch URL FILE
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL --retry 2 --connect-timeout 20 --max-time 600 -o "$2" "$1"
  elif command -v wget >/dev/null 2>&1; then
    wget -q -T 60 -O "$2" "$1"
  else
    return 1
  fi
}

node_ok() {
  command -v node >/dev/null 2>&1 &&
    node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 13) ? 0 : 1)' 2>/dev/null
}

# The official Node 22 build from nodejs.org, checked against its published SHA-256 sum.
install_node() {
  local arch tmp name dest bin tool rc
  case "$(uname -m)" in
    x86_64 | amd64) arch=x64 ;;
    aarch64 | arm64) arch=arm64 ;;
    *) say "No Node download for $(uname -m)."; return 1 ;;
  esac
  tmp=$(mktemp -d) || return 1
  if ! fetch https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt "$tmp/SHASUMS256.txt"; then
    say "Couldn't reach nodejs.org."; rm -rf "$tmp"; return 1
  fi
  name=$(grep -oE "node-v22\.[0-9]+\.[0-9]+-linux-$arch\.tar\.gz" "$tmp/SHASUMS256.txt" | head -n 1)
  if [ -z "$name" ] || ! fetch "https://nodejs.org/dist/latest-v22.x/$name" "$tmp/$name"; then
    say "The Node 22 download failed."; rm -rf "$tmp"; return 1
  fi
  if ! (cd "$tmp" && grep " $name\$" SHASUMS256.txt | sha256sum -c --status); then
    say "The Node download didn't match its checksum, so it wasn't installed."; rm -rf "$tmp"; return 1
  fi
  if [ "$can_root" = yes ]; then dest=/usr/local/lib/node22; bin=/usr/local/bin; else dest="$HOME/.local/node22"; bin="$HOME/.local/bin"; fi
  ${as_root[@]+"${as_root[@]}"} rm -rf "$dest" &&
    ${as_root[@]+"${as_root[@]}"} mkdir -p "$dest" "$bin" &&
    ${as_root[@]+"${as_root[@]}"} tar -xzf "$tmp/$name" -C "$dest" --strip-components=1
  rc=$?
  rm -rf "$tmp"
  [ "$rc" -eq 0 ] || { say "Couldn't unpack Node into $dest."; return 1; }
  for tool in node npm npx; do ${as_root[@]+"${as_root[@]}"} ln -sf "$dest/bin/$tool" "$bin/$tool"; done
  case ":$PATH:" in
    *":$bin:"*) ;;
    *)
      export PATH="$bin:$PATH"
      for f in "$HOME/.bashrc" "$HOME/.profile"; do
        grep -qsF "$bin" "$f" || printf '\nexport PATH="%s:$PATH"\n' "$bin" >> "$f"
      done
      ;;
  esac
  hash -r
}

# 1. Node
if node_ok; then
  say "Node $(node --version) is ready."
else
  say "Node 22.13 or newer is needed (found: $(node --version 2>/dev/null || echo none)). Installing Node 22…"
  install_node
  if node_ok; then
    say "Node $(node --version) is ready at $(command -v node)."
    case "$(command -v node)" in "$HOME"/*) say "New shells may need: export PATH=\"$HOME/.local/bin:\$PATH\"" ;; esac
  else
    missing+=("Node 22.13+")
  fi
fi

# 2. Python Playwright
py=$(command -v python3 || command -v python || true)
playwright_ok() { [ -n "$py" ] && "$py" -c 'import playwright' 2>/dev/null; }
if [ -z "$py" ]; then
  missing+=("Python 3")
elif playwright_ok; then
  say "Python Playwright is ready."
else
  say "Installing Python Playwright…"
  "$py" -m pip --version >/dev/null 2>&1 || "$py" -m ensurepip --user >/dev/null 2>&1 || true
  for extra in "" "--user" "--user --break-system-packages"; do
    # shellcheck disable=SC2086 # $extra holds zero or more separate options
    "$py" -m pip install --quiet --disable-pip-version-check $extra playwright >/dev/null 2>&1 && break
  done
  if playwright_ok; then say "Python Playwright is ready."; else missing+=("Python Playwright"); fi
fi

# 3. Chromium for Playwright, tested by launching it
chromium_ok() {
  playwright_ok && "$py" - >/dev/null 2>&1 <<'PY'
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    p.chromium.launch().close()
PY
}
if ! playwright_ok; then
  missing+=("Chromium")
elif chromium_ok; then
  say "Chromium starts."
else
  say "Installing Chromium for Playwright…"
  if [ "$can_root" = yes ]; then
    ${limit[@]+"${limit[@]}"} "$py" -m playwright install --with-deps chromium >/dev/null 2>&1 || true
  fi
  chromium_ok || ${limit[@]+"${limit[@]}"} "$py" -m playwright install chromium >/dev/null 2>&1 || true
  if chromium_ok; then say "Chromium starts."; else missing+=("Chromium"); fi
fi

# 4. The repository itself
format=$(git rev-parse --show-object-format 2>/dev/null || true)
if [ "$format" = sha256 ]; then
  say "Repository: $(git rev-parse --short=12 HEAD 2>/dev/null) on $(git rev-parse --abbrev-ref HEAD 2>/dev/null), SHA-256 format as expected."
else
  say "This folder isn't a SHA-256 checkout of the repository (format: ${format:-none}). Clone it with: git clone https://github.com/Eran-Barak/tama-atlas"
fi

if [ "${#missing[@]}" -eq 0 ]; then
  say "Ready: every check can run here. Before a pull request: TZ=America/New_York node tools/check-all.mjs"
else
  list=$(IFS=,; printf '%s' "${missing[*]}" | sed 's/,/, /g')
  case " ${missing[*]} " in
    *"Node 22.13+"*) say "Missing: $list. The build and every check need Node 22.13 or newer, so install it before changing the site." ;;
    *) say "Missing: $list. Run node tools/check-all.mjs quick here; the browser groups (accounts, site, games, ufo, fold) run on the pull request." ;;
  esac
fi
exit 0
