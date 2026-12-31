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
- Local: CLAIMED Antigravity 2026-12-30. run JS tests, verify widget on device (30-min refresh, stale temps hidden), browser-test CSP before adding.
- Red Moon: name only, discreet, no explanation/dates/titles in UI/code/logs/screenshots.
- [x] Local build + tests run and result recorded below. (On-device widget check still blocked: no ADB device attached.)
- [x] Travis latest main/PR builds green.
- [ ] Outstanding fixes finished or listed with blocker. (On-device widget verification + WebView `file://` CSP check remain until device attached.)

## Penny (separate repo, Muse read-only)
- Penny at C:\VSCODE\Penny, main eaa87a8f. Muse cannot push Penny.
- Antigravity/Mark: apply Walmart % Off tooltip + log panel patch (prepared by Muse, in Mark's workspace penny-walmart-fix/), run tests, build `scripts\build_desktop_app.bat`, commit+push. Do NOT touch tools/ebay-muse/ (locally modified, separate lane).

## Log
- 2026-12-30 Muse: created this file. All 8 Travis builds passing at last check. Card Scout PWA live. Qu'ikn PRs #77/#80/#81 open.
- 2026-12-30 Antigravity, main `3797ae3`: ran local checks and verified CI.
  - JS unit tests (`node --test tests/calendar.test.js tests/pages.test.js`): 19/19 passed (508ms).
  - Java tests: `WebTest` 39/39 passed, `AlertsTest` 13/13 passed, `OrbitsTest` 6/6 passed, `DownloadTest` 15/15 passed (throwaway PKCS12 keystore outside repo, deleted afterward).
  - APK build (`build.ps1`): passed (v2 + v3 signatures verified).
  - Widget code review: `Widget.java`/`Refresh.java` confirm 30-min periodic JobScheduler (5-min flex, persisted) and stale temps hidden (`< 2h` shows temp, else `—`). Minor note: `Refresh.onStopJob` calls `worker.interrupt()` without a null-check.
  - Browser CSP test (Playwright over local HTTP, synthetic mocks across all 5 tabs): candidate policy (`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https:; connect-src 'self' https://api.open-meteo.com https://geocoding-api.open-meteo.com https://air-quality-api.open-meteo.com https://services.swpc.noaa.gov https://ll.thespacedevs.com https://query1.finance.yahoo.com https://celestrak.org https://api.wikimedia.org; object-src 'none'; base-uri 'self'; form-action 'self'`) produced 0 CSP violations, 0 page errors, 0 console errors. Not added to `docs/index.html` yet because `file://` Android WebView loading has not been tested on device.
  - GitHub/Travis checks on `3797ae3`: `Travis CI - Branch`, `Dependabot`, `deploy`, `report-build-status`, `build`, `Analyze (java-kotlin)`, `Analyze (javascript-typescript)` all completed/success.
  - Blocker: no Android device attached (`adb devices -l` empty), so on-device widget install/refresh check and WebView CSP test remain pending.
