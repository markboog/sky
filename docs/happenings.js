// Extra sky happenings: live rocket launches, NOAA aurora/Kp index, meteor showers, eclipses, and supermoons.
const meteorShowers = [
  {name: "Quadrantids", month: 1, day: 4, zhr: 80, radiant: "Bootes (NE)", note: "Short, sharp peak with bright blue-white fireballs."},
  {name: "Lyrids", month: 4, day: 22, zhr: 18, radiant: "Lyra (E)", note: "Fast meteors from Comet Thatcher; occasional bright trails."},
  {name: "Eta Aquariids", month: 5, day: 6, zhr: 50, radiant: "Aquarius (SE)", note: "Debris from Halley's Comet; strongest before dawn."},
  {name: "Perseids", month: 8, day: 12, zhr: 90, radiant: "Perseus (NE)", note: "Summer favorite with warm nights and frequent bright meteors."},
  {name: "Orionids", month: 10, day: 21, zhr: 20, radiant: "Orion (SE)", note: "Second annual shower from Halley's Comet."},
  {name: "Leonids", month: 11, day: 17, zhr: 15, radiant: "Leo (E)", note: "Known for fast meteors and occasional historic storms."},
  {name: "Geminids", month: 12, day: 14, zhr: 120, radiant: "Gemini (E)", note: "Strongest annual shower, often slow, bright, and colorful."},
  {name: "Ursids", month: 12, day: 22, zhr: 10, radiant: "Ursa Minor (N)", note: "Quiet winter shower radiating near the Little Dipper."}
];

/** Returns upcoming meteor shower peaks sorted chronologically with countdown and moon brightness. */
function nextShowers(nowMs, count = 2, moonFn = null) {
  const year = new Date(nowMs).getUTCFullYear();
  const list = [];
  for (const s of meteorShowers) {
    let peak = Date.UTC(year, s.month - 1, s.day, 6, 0, 0);
    if (peak < nowMs - 86400000) peak = Date.UTC(year + 1, s.month - 1, s.day, 6, 0, 0);
    const days = Math.max(0, Math.round((peak - nowMs) / 86400000));
    const moon = moonFn ? moonFn(peak) : null;
    list.push({...s, peak, days, moon});
  }
  return list.sort((a, b) => a.peak - b.peak).slice(0, count);
}

function kpSummary(kp, lat) {
  const hemi = lat < 0 ? "southern" : "northern";
  const absLat = Math.abs(lat || 0);
  if (kp >= 7) return {level: "G3+ strong storm", note: "Strong aurora chance — watch low on the " + hemi + " horizon!"};
  if (kp >= 6) return {level: "G2 moderate storm", note: absLat >= 40 ? "Good aurora chance on the " + hemi + " horizon under dark skies." : "Aurora shifted well toward mid-latitudes."};
  if (kp >= 5) return {level: "G1 minor storm", note: absLat >= 45 ? "Possible aurora low on the " + hemi + " horizon if clouds clear." : "Aurora mainly visible at higher latitudes."};
  if (kp >= 4) return {level: "Active", note: absLat >= 52 ? "Possible faint aurora far north under dark skies." : "Elevated activity, mostly high latitudes."};
  return {level: "Quiet", note: "Normal geomagnetic activity; aurora stays near the poles."};
}

let cachedLaunches = null, cachedAurora = null, happeningsGen = 0;

function renderHappenings(p) {
  const box = el("happenings-body");
  if (!box) return;
  const nodes = [];
  const shortDate = ms => new Date(ms).toLocaleDateString("en-US", {timeZone: zone, month: "short", day: "numeric", year: "numeric"});
  const daysAway = d => d === 0 ? "Today / Tonight" : d === 1 ? "Tomorrow" : "in " + d + " days";

  // 1. Aurora / Geomagnetic Kp
  const kpRow = part("div", "", "row");
  const kpTitle = part("span", "Aurora activity");
  kpTitle.prepend(icon("star"));
  let kpDetail = "Checking NOAA…";
  let kpNote = "";
  if (cachedAurora && typeof cachedAurora.Kp === "number") {
    const info = kpSummary(cachedAurora.Kp, p.lat);
    kpDetail = "Kp " + cachedAurora.Kp.toFixed(1) + " · " + info.level;
    kpNote = info.note;
  } else if (cachedAurora === false) {
    kpDetail = "Unavailable offline";
  }
  kpRow.append(kpTitle, part("span", kpDetail));
  nodes.push(kpRow);
  if (kpNote) expandable(kpRow, panel => panel.append(factLine(kpNote)));

  // 2. Upcoming Rocket Launches (Launch Library 2)
  nodes.push(part("h3", "Upcoming rocket launches", "subhead"));
  if (!cachedLaunches) {
    nodes.push(part("small", "Checking launch schedule…", "note"));
  } else if (!cachedLaunches.length) {
    nodes.push(part("small", "Launch schedule unavailable right now.", "note"));
  } else {
    for (const l of cachedLaunches.slice(0, 4)) {
      const at = Date.parse(l.net);
      const row = part("div", "", "row");
      const name = part("span", l.name || "Launch");
      name.prepend(icon("send"));
      const when = part("span", Number.isFinite(at) ? time(at, true) : "TBD");
      if (Number.isFinite(at)) timed(when, at, at + 3600000);
      row.append(name, when);
      nodes.push(row);
      expandable(row, panel => panel.append(grid([
        ["Status", l.status?.name || l.status?.abbrev || "Scheduled"],
        ["Pad", l.pad || null],
        ["Location", l.location || null],
        ["Launch time", Number.isFinite(at) ? shortDate(at) + " · " + time(at) : "TBD"]
      ]), factLine("Orbital launches sometimes produce visible twilight plumes or a Starlink 'train' in the nights after liftoff.")));
    }
  }

  // 3. Local astronomical calendar (meteor showers, eclipses, supermoon)
  nodes.push(part("h3", "Sky calendar", "subhead"));
  const moonPct = ms => typeof Astronomy !== "undefined" ? Math.round(100 * Astronomy.Illumination("Moon", new Date(ms)).phase_fraction) : null;
  for (const s of nextShowers(Date.now(), 2, moonPct)) {
    const row = part("div", "", "row");
    const name = part("span", s.name + " meteor shower");
    name.prepend(icon("star"));
    row.append(name, part("span", shortDate(s.peak) + " · " + daysAway(s.days)));
    nodes.push(row);
    expandable(row, panel => panel.append(grid([
      ["Peak rate", "Up to ~" + s.zhr + " meteors/hr"],
      ["Look toward", s.radiant],
      ["Moon on peak night", s.moon === null ? null : s.moon + "% lit" + (s.moon <= 30 ? " (dark sky!)" : s.moon >= 70 ? " (bright moon)" : "")]
    ]), factLine(s.note)));
  }

  if (typeof Astronomy !== "undefined") {
    const now = new Date();
    const solar = Astronomy.SearchGlobalSolarEclipse(now);
    const lunar = Astronomy.SearchLunarEclipse(now);
    for (const [label, e, fact] of [
      ["Next solar eclipse", solar, "Never look directly at the Sun without certified eclipse glasses."],
      ["Next lunar eclipse", lunar, "During a lunar eclipse, Earth's shadow sweeps across the Moon — safe to watch with bare eyes."]
    ]) if (e?.peak?.date) {
      const ms = +e.peak.date, days = Math.max(0, Math.round((ms - Date.now()) / 86400000));
      const kind = e.kind ? e.kind.charAt(0).toUpperCase() + e.kind.slice(1) : "";
      const row = part("div", "", "row");
      const name = part("span", label + (kind ? " (" + kind + ")" : ""));
      name.prepend(icon("crescent"));
      row.append(name, part("span", shortDate(ms) + " · " + daysAway(days)));
      nodes.push(row);
      expandable(row, panel => panel.append(factLine(fact)));
    }
    // Check next supermoon (full moon within ~36 hours of perigee)
    let searchFrom = now;
    for (let i = 0; i < 14; i++) {
      const full = Astronomy.SearchMoonPhase(180, searchFrom, 40);
      if (!full) break;
      const apsis = Astronomy.SearchLunarApsis(new Date(+full.date - 3 * 86400000));
      if (apsis && apsis.kind === 0 && Math.abs(+apsis.time.date - +full.date) <= 36 * 3600000) {
        const ms = +full.date, days = Math.max(0, Math.round((ms - Date.now()) / 86400000));
        const row = part("div", "", "row");
        const name = part("span", "Next supermoon");
        name.prepend(icon("crescent"));
        row.append(name, part("span", shortDate(ms) + " · " + daysAway(days)));
        nodes.push(row);
        expandable(row, panel => panel.append(factLine("A full moon near its closest point to Earth looks up to ~14% wider and ~30% brighter than at its farthest.")));
        break;
      }
      searchFrom = new Date(+full.date + 5 * 86400000);
    }
  }
  box.replaceChildren(...nodes);
}

async function loadHappenings(p) {
  const id = ++happeningsGen;
  // Load caches immediately
  try {
    const l = JSON.parse(localStorage.getItem("launches:v1") || "null");
    if (l?.results) cachedLaunches = l.results.filter(x => Date.parse(x.net) > Date.now() - 3600000);
  } catch {}
  try {
    const a = JSON.parse(localStorage.getItem("aurora:v1") || "null");
    if (a?.data) cachedAurora = a.data;
  } catch {}
  renderHappenings(p);

  // Refresh NOAA Kp every 30 min
  let needAurora = true;
  try {
    const a = JSON.parse(localStorage.getItem("aurora:v1") || "null");
    if (a && Date.now() - a.at < 1800000) needAurora = false;
  } catch {}
  if (needAurora) {
    try {
      const rows = await request("https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json");
      if (Array.isArray(rows) && rows.length) {
        const latest = rows[rows.length - 1];
        if (latest && typeof latest.Kp === "number") {
          cachedAurora = latest;
          try { localStorage.setItem("aurora:v1", JSON.stringify({at: Date.now(), data: latest})); } catch {}
        }
      }
    } catch { if (!cachedAurora) cachedAurora = false; }
  }

  // Refresh Launch Library 2 every 2 hours (15 req/hr free limit)
  let needLaunches = true;
  try {
    const l = JSON.parse(localStorage.getItem("launches:v1") || "null");
    if (l && Date.now() - l.at < 7200000) needLaunches = false;
  } catch {}
  if (needLaunches) {
    try {
      const data = await request("https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=8&mode=list");
      if (Array.isArray(data?.results)) {
        const fresh = data.results
          .filter(x => Date.parse(x.net) > Date.now() - 3600000)
          .map(x => ({name: x.name, net: x.net, status: x.status, pad: x.pad, location: x.location}));
        cachedLaunches = fresh;
        try { localStorage.setItem("launches:v1", JSON.stringify({at: Date.now(), results: fresh})); } catch {}
      }
    } catch { if (!cachedLaunches) cachedLaunches = []; }
  }
  if (id === happeningsGen) renderHappenings(p);
}
