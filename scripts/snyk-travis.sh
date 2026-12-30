#!/usr/bin/env bash
# Snyk on Travis instead of GitHub Actions (Actions quota / $0 budget).
# Free-plan private-test budget: 200 Open Source + 100 Code tests/month TOTAL
# across the Snyk org, so this runs ONLY on Travis cron (weekly) or manual API
# builds -- never on PR/push, which burned the limit via Snyk PR checks.
# Requires SNYK_TOKEN as a Travis repo env var (Settings > Environment Variables,
# display value OFF). Without it, skips cleanly so required Travis check stays green.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ "${TRAVIS_EVENT_TYPE:-}" != "cron" ] && [ "${TRAVIS_EVENT_TYPE:-}" != "api" ]; then
  echo "Snyk: skipped (event=${TRAVIS_EVENT_TYPE:-unknown}; weekly Travis cron only, free-tier test budget)"
  exit 0
fi
if [ -z "${SNYK_TOKEN:-}" ]; then
  echo "Snyk: skipped (SNYK_TOKEN not set in Travis env vars; see repo Settings > Environment Variables)"
  exit 0
fi
# Pinned Snyk CLI 1.1310.0 (same pin as former Actions workflow)
if command -v npm >/dev/null 2>&1; then
  export NPM_CONFIG_PREFIX="$(mktemp -d)/npm"
  npm install --global --silent snyk@1.1310.0
  export PATH="$NPM_CONFIG_PREFIX/bin:$PATH"
else
  tmp="$(mktemp -d)"; curl -fsSL -o "$tmp/snyk" "https://static.snyk.io/cli/v1.1310.0/snyk-linux"
  chmod +x "$tmp/snyk"; export PATH="$tmp:$PATH"
fi

npm ci
snyk test --severity-threshold=low --json-file-output=snyk-oss.json
snyk code test --severity-threshold=low --sarif-file-output=snyk-code.sarif
