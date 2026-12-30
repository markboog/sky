# Security

Report suspected leaks or security issues privately to the repository owner.
Do not include real credentials, tokens, or private data in an issue, pull
request, or agent transcript; use a synthetic reproduction and name the
affected file/function only.

## Automated checks

- Gitleaks secret scan: GitHub Actions (`.github/workflows/gitleaks.yml`, pull
  requests + weekly) and Travis CI (`scripts/security.sh`, every build).
- Semgrep CE SAST (blocking): GitHub Actions (weekly) and Travis CI
  (`scripts/security.sh`, every build), same rulesets.
- Dependabot: security alerts/fixes enabled in repo settings; version updates
  monthly and grouped (`.github/dependabot.yml`). Security updates are not
  delayed by the monthly version schedule.
- Branch protection on `main` (no force pushes).
- Snyk Open Source (npm) + Snyk Code (medium+): `.github/workflows/snyk.yml`,
  weekly, token-gated.
- Codecov: coverage uploaded from CI when `CODECOV_TOKEN` is set (`codecov.yml`).

## Manual enablement (dashboard-only, cannot be done from the repo)

- CodeScene is a GitHub App / hosted project, so it cannot be enabled by a
  commit. In CodeScene, add this repository as a project (or extend the
  existing GitHub App installation to it) and enable PR integration / delta
  analysis against `main`. Until then there is no CodeScene coverage here;
  Semgrep + Snyk Code are the in-repo substitutes.
- Snyk and Codecov uploads are token-gated: add `SNYK_TOKEN` and
  `CODECOV_TOKEN` as repository Actions secrets (free tiers) to turn the
  weekly Snyk workflow and Codecov uploads on. Without the secrets those
  steps skip with a notice instead of failing.
