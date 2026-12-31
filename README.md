# Sky & Weather

Open the Android app or the GitHub Pages site. Use the plus button to search for a city, save the phone's current position, rename a location or remove it. Selecting a place changes the home-screen widget. The Android app stores places locally and sends coordinates to Open-Meteo for forecasts. Location access is optional and requested only when you tap Use my location.

The widget defaults to four columns and one row. Tap it for the local clock, hourly forecast, moon illumination, rising and setting times, and planetary viewing windows. Android schedules updates about every 30 minutes. The widget hides temperatures older than two hours.

Planet windows are estimates for the five bright planets, sampled at ten-minute intervals when the Sun is at least six degrees below the horizon and the planet is at least five degrees above it. Events include lunar quarters, lunar apsides, close Moon–planet approaches, solstices and equinoxes.

The tabs at the bottom switch between Weather, Sky, Satellites and Calendar. The icons in docs/icons.js were drawn for Sky.

## Pages

- **Today:** the day at a glance, your calendar, a story from this date (Wikipedia) and a fact.
- **Weather** and **Sky:** tap a day, planet or event for details. The Moon section shows the month's phases in order.
- **Markets:** world indexes, commodities and large companies, from Yahoo Finance. Android app only.
- **Reading:** newsletters you follow, a reader, and Send to Kindle through your own email app. Android app only.

A private `.build/writers.json` can hold the writers a build starts with. It is ignored by git, like the aliases.

## Calendar

The Android app shows the phone's calendars. Google Calendar can show a calendar while Android's copy of it is switched off, which hides its events from every other app. Under Phone calendars, Sky keeps the ticked ones switched on, checking whenever you open the app or its calendar. Calendars that are already on start out ticked. Android has no smaller permission for this than changing calendars, but Sky only sets those two switches and never adds, edits or deletes an event. As a backup, open Calendar, tap Subscribe and paste its iCal link. Sky keeps the link and the last good copy in its private storage, never logs the link, and checks for changes when you open the calendar, at most once an hour. Only https and webcal links work. An event found in both places is shown once.

## Build

The web files are in docs. The bundled Astronomy Engine browser script is from the pinned npm package and retains its MIT license. For Android, extract Microsoft JDK 17.0.18+8, Android platform 35 revision 2, and Windows build tools 35.0.0 into .build. Place Mozilla Rhino 1.7.15 at .build/rhino.jar. Run pwsh -File build.ps1. Run node --test tests/calendar.test.js tests/pages.test.js to check the pages; tests/DownloadTest.java checks the subscription download against a local secure server, and tests/WebTest.java checks which addresses the reading list may contact. The script produces a locally signed APK at .build/sky.apk. Keep the development keystore private for future updates.

Weather and geocoding by [Open-Meteo](https://open-meteo.com/). Sky positions by [Astronomy Engine](https://github.com/cosinekitty/astronomy).

## CI and quality

- **GitHub Actions**: [CI](.github/workflows/ci.yml) runs the Node 22 JS unit tests once with built-in LCOV coverage (skipping Markdown-only changes). [Gitleaks](.github/workflows/gitleaks.yml) and [Semgrep CE](.github/workflows/semgrep.yml) run on `ubuntu-slim` (PRs, `main`, weekly).
- **Travis CI**: [`.travis.yml`](.travis.yml) configures Node 22 JS unit tests on `main`. Enable `markboog/sky` in [Travis CI](https://app.travis-ci.com/github/markboog) with fork-sharing settings OFF.
- **CodeScene**: **7.56** Code Health on `main` (Hotspot `8.3`, 5,510 LOC) — [view project](https://codescene.io/projects/89872/jobs/9112363/results).
- **Codecov**: [codecov.yml](codecov.yml) sets `project` and `patch` to `target: auto`, `threshold: 1%`. Dashboard: [app.codecov.io/gh/markboog/sky](https://app.codecov.io/gh/markboog/sky).

## Development tools

The JetBrains educational pack is available through 2027-02-17. Renew before it expires. Rider, DataGrip, PyCharm, and WebStorm are installed via JetBrains Toolbox; sign in to activate.

## Updates (OTA)

Web changes (`docs/`) update themselves — no ADB, no reinstall. The Android
app checks `https://markboog.github.io/sky/version.json` on launch, on
resume (at most every 15 minutes), and hourly while open. When `webBuild`
increases it downloads the listed files, verifies each size and SHA-256,
swaps them in atomically, and reloads. Any failure keeps the last good copy,
and the bundled assets remain the offline fallback. The widget picks up web
changes the next time the app runs. The hosted site does the same via its
service worker plus an hourly `version.json` check.

After changing anything in `docs/`, run `node scripts/version.mjs` (bumps
`webBuild`, refreshes hashes) and commit `docs/version.json` with the change;
a test fails if the manifest is stale. Bump `docs/sw.js` cache version too.

Only native changes (`android/`, manifest, widget, bridge) need a new APK:
bump `versionCode`/`versionName`, build, and publish the APK as a GitHub
release. Installed apps then show a one-tap download prompt — Android does
not allow silent installs outside an app store, so that tap is unavoidable.
