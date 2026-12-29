# Sky & Weather

Open the Android app or the GitHub Pages site. Use the plus button to search for a city, save the phone's current position, rename a location or remove it. Selecting a place changes the home-screen widget. The Android app stores places locally and sends coordinates to Open-Meteo for forecasts. Location access is optional and requested only when you tap Use my location.

The widget defaults to four columns and one row. Tap it for the local clock, hourly forecast, moon illumination, rising and setting times, and planetary viewing windows. Android schedules updates about every 30 minutes. The widget hides temperatures older than two hours.

Planet windows are estimates for the five bright planets, sampled at ten-minute intervals when the Sun is at least six degrees below the horizon and the planet is at least five degrees above it. Events include lunar quarters, lunar apsides, close Moon–planet approaches, solstices and equinoxes.

The tabs at the bottom switch between Weather, Sky, Satellites and Calendar. The icons in docs/icons.js were drawn for Sky.

## Calendar

The Android app shows the phone's calendars. Google Calendar can show a calendar while Android's copy of it is switched off, which hides its events from every other app. Under Phone calendars, Sky keeps the ticked ones switched on, checking whenever you open the app or its calendar. Calendars that are already on start out ticked. Android has no smaller permission for this than changing calendars, but Sky only sets those two switches and never adds, edits or deletes an event. As a backup, open Calendar, tap Subscribe and paste its iCal link. Sky keeps the link and the last good copy in its private storage, never logs the link, and checks for changes when you open the calendar, at most once an hour. Only https and webcal links work. An event found in both places is shown once.

## Build

The web files are in docs. The bundled Astronomy Engine browser script is from the pinned npm package and retains its MIT license. For Android, extract Microsoft JDK 17.0.18+8, Android platform 35 revision 2, and Windows build tools 35.0.0 into .build. Place Mozilla Rhino 1.7.15 at .build/rhino.jar. Run pwsh -File build.ps1. Run node --test tests/calendar.test.js to check the calendar code; tests/DownloadTest.java checks the subscription download against a local secure server. The script produces a locally signed APK at .build/sky.apk. Keep the development keystore private for future updates.

Weather and geocoding by [Open-Meteo](https://open-meteo.com/). Sky positions by [Astronomy Engine](https://github.com/cosinekitty/astronomy).
