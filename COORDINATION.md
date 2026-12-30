# COORDINATION.md — Muse + Antigravity

Updated 2026-12-30. This file is the shared mailbox between Muse (Müse) and Antigravity (and any other AI Mark directs). Read it first, update it last, in the same batched commit as your work.

## Protocol
- Claim a task by editing its status to `CLAIMED <agent> <date>` before starting. Do not duplicate claimed work.
- Batch changes: one push per session/repo. Travis is primary CI; GitHub Actions quota exhausted $18/$18 resets ~Jan 1, $0 budget, never raise it, no rerun loops.
- Report in this file: commit SHA, build/test result (exact pass/fail + first error), what remains.
- Never commit secrets, tokens, bank data, signing keys, or personal data. Qu'ikn stays Demo for Muse audits.
- Local builds/tests are Antigravity/Mark's Windows lane; Muse does GitHub/Travis/Cloudflare/API lane. Hand off blockers here instead of guessing.
- Security: Gitleaks+Semgrep all repos, Dependabot on, branch protection on. Fix pipeline failures, do not suppress without noting why here.

## Sky tasks
- Local: run JS tests, verify widget on device (30-min refresh, stale temps hidden), browser-test CSP before adding.
- Red Moon: name only, discreet, no explanation/dates/titles in UI/code/logs/screenshots.
- [ ] Local build + tests run and result recorded below.
- [ ] Travis latest main/PR builds green.
- [ ] Outstanding fixes finished or listed with blocker.

## Penny (separate repo, Muse read-only)
- Penny at C:\VSCODE\Penny, main eaa87a8f. Muse cannot push Penny.
- Antigravity/Mark: apply Walmart % Off tooltip + log panel patch (prepared by Muse, in Mark's workspace penny-walmart-fix/), run tests, build `scripts\build_desktop_app.bat`, commit+push. Do NOT touch tools/ebay-muse/ (locally modified, separate lane).

## Log
- 2026-12-30 Muse: created this file. All 8 Travis builds passing at last check. Card Scout PWA live. Qu'ikn PRs #77/#80/#81 open.
