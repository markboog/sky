#!/usr/bin/env bash
# Free security scans for Travis (mirrors .github/workflows/gitleaks.yml + semgrep.yml).
# Snyk needs SNYK_TOKEN, so it stays GitHub-Actions-only; Semgrep CE + Gitleaks are
# the free, no-secret alternative. No secrets are used here.
set -euo pipefail
cd "$(dirname "$0")/.."
work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT

echo "== Gitleaks =="
version=8.30.1
sha256=551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb
curl -fsSL --retry 3 -o "$work/gitleaks.tar.gz" "https://github.com/gitleaks/gitleaks/releases/download/v${version}/gitleaks_${version}_linux_x64.tar.gz"
echo "$sha256  $work/gitleaks.tar.gz" | sha256sum -c -
tar -xzf "$work/gitleaks.tar.gz" -C "$work" gitleaks
"$work/gitleaks" detect --source . --redact --no-banner

echo "== Semgrep CE =="
# --user works on the system Python (node/java images); Travis Python
# virtualenvs reject it, so fall back to a plain install there.
python3 -m pip install --user --disable-pip-version-check semgrep==1.190.0 \
  || python3 -m pip install --disable-pip-version-check semgrep==1.190.0
SEMGREP="$(command -v semgrep || echo "$HOME/.local/bin/semgrep")"
"$SEMGREP" scan --config p/javascript --config p/java --config p/owasp-top-ten --config p/security-audit --config p/secrets --metrics=off --error docs android/src .github
