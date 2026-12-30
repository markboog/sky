# Sky & Weather agent instructions

## Start here

1. Confirm you are in the canonical repository root (`C:\VSCODE\sky` on Windows). Do not use retired copies under `.codex\visualizations\...`.
2. Read `README.md` and (when present locally) `.local/HANDOFF.md` for the latest build status, device verification state, and open items.
3. Run `git status -sb` and `git log -n 5 --oneline` before editing.

## Repository layout

- `docs/` — shared web app and Android WebView assets (GitHub Pages serves `main/docs`). Bump the cache version in `docs/sw.js` when changing web assets.
- `android/src/` and `android/res/` — native Android wrapper, widget (`Widget.java`, `Refresh.java`), calendar reader (`CalendarData.java`, `Calendars.java`), iCal subscription (`Feed.java`, `Download.java`), newsletter/feed engine (`Web.java`, `Writers.java`, `Picture.java`), Kindle PDF builder (`Article.java`, `Attachments.java`), and `Main.java` WebView bridge.
- `tests/` — `calendar.test.js`, `pages.test.js`, `DownloadTest.java`, `WebTest.java`.
- `build.ps1` — builds, aligns, signs, and verifies `.build/sky.apk` (package `org.markboog.sky`).
- `.build/` (gitignored, private) — JDK 17, Android platform 35, build tools 35.0.0, Rhino, signing keystore (`sky.keystore`), optional private `writers.json` and `aliases.json`. Preserve the keystore for in-place APK updates.
- `.local/` (gitignored, private) — cross-agent `HANDOFF.md`, local diagnostic scripts (`Check-Sky.py`, `browser_check.py`, `Outline.java`), screenshots (`shots/`), drafts, and archived handoffs.

## Privacy and public-repo rules

`https://github.com/markboog/sky` is **public**. Never commit, print, or transmit:

- `.build/` or `.local/` contents, signing keys, `writers.json`, or `aliases.json`.
- Real calendar names, event titles, event dates, account IDs, Red Moon dates, or personal aliases.
- Personal email addresses, Kindle addresses, private feed/subscription URLs, Google Apps Script exec URLs, tokens, or Drive folder IDs.
- Device serial numbers, wireless ADB endpoints/IPs, or local Windows usernames/paths containing private identifiers.
- Screenshots of the Today tab, the top Red Moon banner, or an email app's `From:` header.

Use synthetic data in tracked tests and documentation. Inspect `git status` and `git diff` before committing or pushing.

## Build and test commands

Run from the repository root:

```powershell
# JS unit tests
node --test tests/calendar.test.js tests/pages.test.js

# Java reading/feed security tests
& ".build\jdk-17.0.18+8\bin\javac.exe" -encoding UTF-8 -cp ".build/android-35/android.jar" -d .build/jt2 android/src/Web.java android/src/Writers.java tests/WebTest.java
& ".build\jdk-17.0.18+8\bin\java.exe" -cp ".build/jt2;.build/android-35/android.jar" org.markboog.sky.WebTest

# Signed Android APK build
pwsh -NoProfile -File build.ps1

# Install on paired Android device (check `adb devices` first)
adb install -r .build/sky.apk
```

For `DownloadTest`, run `org.markboog.sky.DownloadTest <temp-keystore> <password>` with a throwaway PKCS12 keystore generated outside the repo and deleted afterward.

If `.local/browser_check.py` is present, run `python -X utf8 .local/browser_check.py` to exercise the Reading feed, filters, political-leaning slider/Mix, Summarize, black/cream reader, and Kindle flow with Playwright.

## Safety and collaboration rules

- The user authorized building, installing to the paired Android device, and committing/pushing Sky changes to `origin/main` as they are made, **after** running tests and scanning the staged diff for private data. Still ask before force-pushing, changing phone system/battery/network settings, writing calendar records, or sending any email.
- During phone Kindle tests, use a fake `@kindle.com` address, confirm the email draft fields safely (redacting `From:`), and discard the draft without sending.
- Do not change unrelated files or re-enable public Drive sharing on any external Google Apps Script helper.
- At the end of any working turn that changes code, builds, verification state, or open items, update `.local/HANDOFF.md` so Claude, Codex, and Antigravity stay synchronized.

## CI budget policy (2026-12-30) — batch, Travis first, Actions last

GitHub Actions free quota was exhausted in Dec 2026 ($18/$18 included usage, $0 budget so nothing billed; Qu'ikn alone ~$16.33 of $18.70 gross, 1,000+ runs). Cause: many small pushes/PR updates from several AIs, each triggering 3-4 separate workflows, merge-to-main rerunning the same tree, and Windows runners billing at a multiplier. It was frequency x fan-out x Windows, not one big job.

Rules for every AI/human working here:
- BATCH changes: accumulate a coherent set locally, push once. No push-per-tiny-fix, no PR update per comment. Aim: one PR push per work session unless a fix is urgent.
- Travis CI is the primary per-push/PR pipeline (Linux tests + security where configured, auto-cancel on). Wait for Travis before pushing again.
- GitHub Actions is reserved for what Travis cannot do: Windows/WPF tests (Qu'ikn), Pages deploy, weekly scheduled security scans (Semgrep/Snyk), and manual dispatch. Do not add new Actions workflows for Linux checks Travis can run.
- Keep concurrency cancel-in-progress, paths-ignore for docs/Markdown, ubuntu-slim for Linux jobs, and timeout-minutes on every job.
- Do not rerun failed/quota-blocked Actions jobs repeatedly, do not raise the $0 budget, and do not merge-then-push follow-ups that retrigger everything — amend/batch into the open PR.
- Docs-only changes should not run CI at all.

- Security scanning: OSV-Scanner + Trivy on Travis (`scripts/security-deps.sh`, gate HIGH/CRITICAL), Semgrep+Gitleaks in `scripts/security.sh`, Dependabot weekly. Snyk weekly-schedule/manual only (free-tier private-test limit); do not re-add Snyk PR checks.
