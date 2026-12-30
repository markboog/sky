#!/usr/bin/env bash
# Extra dependency/filesystem scans on Travis: OSV-Scanner (Google) + Trivy (Aqua).
# Free, no account/token, no private-test limit. Snyk stays weekly-only (Actions
# schedule) because its free plan caps private tests org-wide and PR checks burned it.
# SAST = Semgrep CE, secrets = Gitleaks (scripts/security.sh), updates = Dependabot.
# Gate: OSV CVSS >= 7.0 (HIGH/CRITICAL) blocks; lower findings printed only.
# Trivy secret+misconfig blocks (vuln DB skipped: OSV covers vulns, Trivy DB is ~1GB/build).
set -euo pipefail
cd "$(dirname "$0")/.."
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
curl -fsSL -o "$tmp/osv-scanner" "https://github.com/google/osv-scanner/releases/download/v2.8.1/osv-scanner_linux_amd64"
chmod +x "$tmp/osv-scanner"
curl -fsSL -o "$tmp/trivy.tar.gz" "https://github.com/aquasecurity/trivy/releases/download/v0.77.0/trivy_0.77.0_Linux-64bit.tar.gz"
tar -xzf "$tmp/trivy.tar.gz" -C "$tmp" trivy
echo "== OSV-Scanner (dependency vulns, all lockfiles/manifests) =="
set +e; "$tmp/osv-scanner" scan source -r . --format json --output-file "$tmp/osv.json"; osv_rc=$?; set -e
if [ "$osv_rc" -ne 0 ] && [ "$osv_rc" -ne 1 ] && [ "$osv_rc" -ne 128 ]; then
  echo "OSV-Scanner error rc=$osv_rc" >&2; exit "$osv_rc"
fi
python3 - "$tmp/osv.json" <<'PYEOF'
import json,sys
try: data=json.load(open(sys.argv[1]))
except Exception: print("OSV: no packages found"); sys.exit(0)
bad=[]
for res in data.get("results",[]):
 for pkg in res.get("packages",[]):
  for g in pkg.get("groups",[]):
   sev=float(g.get("max_severity") or 0)
   print(f"OSV {pkg['package']['name']}@{pkg['package']['version']} {','.join(g.get('ids',[]))} CVSS {sev}")
   if sev>=7.0: bad.append(g)
if bad: print(f"FAIL: {len(bad)} HIGH/CRITICAL dependency vuln(s)"); sys.exit(1)
print("OSV: no HIGH/CRITICAL dependency vulns")
PYEOF
echo "== Trivy fs (secret+misconfig) =="
"$tmp/trivy" fs --scanners secret,misconfig --exit-code 1 --no-progress .
echo "OSV-Scanner + Trivy: pass"
