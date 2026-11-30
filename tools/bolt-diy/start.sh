#!/usr/bin/env bash
# Start the same bolt.diy release against an OpenAI-compatible inference provider.
set -euo pipefail

revision=55801025819399b5616056474fb4190df555f128
checkout=${BOLT_DIY_DIR:-"${XDG_CACHE_HOME:-$HOME/.cache}/hero-siege-bolt/v1.0.3"}
port=${BOLT_PORT:-5173}

if [[ ! -e "$checkout" ]]; then
  mkdir -p "$(dirname "$checkout")"
  git clone --depth 1 --branch v1.0.3 https://github.com/stackblitz-labs/bolt.diy.git "$checkout"
fi
cd "$checkout"
if [[ "$(git rev-parse HEAD)" != "$revision" ]]; then
  echo "Set BOLT_DIY_DIR to a clean checkout of bolt.diy at $revision." >&2
  exit 1
fi

# The server reads its provider settings from Wrangler's ignored .dev.vars.
# Preserve a configured checkout and keep newly supplied credentials owner-readable.
if [[ ! -f .dev.vars ]]; then
  : "${OPENAI_LIKE_API_BASE_URL:?Set the provider base URL, including /v1}"
  : "${OPENAI_LIKE_API_KEY:?Set the provider key (a local adapter may accept a dummy value)}"
  (umask 077; node --input-type=module <<'JS'
import { writeFileSync } from "node:fs";
const keys = ["OPENAI_LIKE_API_BASE_URL", "OPENAI_LIKE_API_KEY"];
const config = keys.map(key => key + "=" + JSON.stringify(process.env[key])).join("\n") + "\n";
writeFileSync(".dev.vars", config, { mode: 0o600, flag: "wx" });
JS
  )
fi

if command -v corepack >/dev/null; then
  pm=(corepack pnpm)
else
  pm=(pnpm)
fi
if [[ "$("${pm[@]}" --version)" != 9.15.9 ]]; then
  echo "This release uses pnpm 9.15.9. Install it or enable Corepack." >&2
  exit 1
fi
ELECTRON_SKIP_BINARY_DOWNLOAD=1 PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 HUSKY=0 "${pm[@]}" install --frozen-lockfile
exec "${pm[@]}" exec react-router dev --host 127.0.0.1 --port "$port" --strictPort
