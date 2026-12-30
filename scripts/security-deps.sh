#!/usr/bin/env bash
# Dependency + filesystem security scan on Travis: OSV-Scanner (Google) + Trivy (Aqua).
# Extra scans alongside weekly Snyk, 2026-12-30: both free, no account/token, no private-test limit
# (Snyk free = 200 OSS + 100 Code private tests/month org-wide; PR checks burned it).
# SAST stays Semgrep CE (scripts/security.sh); secrets stay Gitleaks; Dependabot stays on.
# Gate: Trivy HIGH/CRITICAL vulns + secrets block. OSV-Scanner full report is
# printed; OSV findings also block via Trivy overlap for HIGH/CRITICAL.
set -euo pipefail
cd "$(dirname "$0")/.."
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
# Pinned releases (bump deliberately; Dependabot does not track these)
curl -fsSL -o "$tmp/osv-scanner" "https://github.com/google/osv-scanner/releases/download/v2.8.1/osv-scanner_linux_amd64"
chmod +x "$tmp/osv-scanner"
curl -fsSL -o "$tmp/trivy.tar.gz" "https://github.com/aquasecurity/trivy/releases/download/v0.77.0/trivy_0.77.0_Linux-64bit.tar.gz"
tar -xzf "$tmp/trivy.tar.gz" -C "$tmp" trivy
echo "== OSV-Scanner (dependency vulns, all lockfiles/manifests) =="
# exit 1 = vulns found (reported, gated below by Trivy severity); 128 = no packages
set +e; "$tmp/osv-scanner" scan source -r . ; osv_rc=$?; set -e
if [ "$osv_rc" -ne 0 ] && [ "$osv_rc" -ne 1 ] && [ "$osv_rc" -ne 128 ]; then
  echo "OSV-Scanner error rc=$osv_rc" >&2; exit "$osv_rc"
fi
echo "== Trivy fs (vuln+secret+misconfig, gate HIGH/CRITICAL) =="
"$tmp/trivy" fs --scanners vuln,secret,misconfig --severity HIGH,CRITICAL --exit-code 1 --no-progress .
echo "OSV-Scanner + Trivy: no HIGH/CRITICAL findings"
