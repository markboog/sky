// Top-down ecliptic Solar System model (angles to scale; sizes & distances compressed)
// with real-time colored alignment lines and clickable upcoming formation dates.
const solarBodies = [
  {name: "Mercury", short: "Me", color: "#c2b8aa", size: 8,   orbit: 0.14, outer: false, note: "Innermost, fastest planet — completes an orbit in 88 days."},
  {name: "Venus",   short: "Ve", color: "#f0d399", size: 11.5, orbit: 0.22, outer: false, note: "Brightest planet in our sky, wrapped in thick reflective clouds."},
  {name: "Earth",   short: "Ea", color: "#5cb8ff", size: 12.5, orbit: 0.31, outer: false, note: "Home planet (with the Moon's orbital angle exaggerated for visibility)."},
  {name: "Mars",    short: "Ma", color: "#e57352", size: 10.5,   orbit: 0.40, outer: true,  note: "Closest outer planet; oppositions bring it brightest every ~26 months."},
  {name: "Jupiter", short: "Ju", color: "#e0b084", size: 18, orbit: 0.56, outer: true,  note: "Largest planet — more massive than all the other planets combined."},
  {name: "Saturn",  short: "Sa", color: "#e8d29c", size: 15.5,   orbit: 0.69, outer: true,  ring: true, note: "Ringed gas giant; oppositions put its rings square to sunlight."},
  {name: "Uranus",  short: "Ur", color: "#8ee1e8", size: 13, orbit: 0.80, outer: true,  note: "Ice giant tipped nearly sideways on its orbital plane."},
  {name: "Neptune", short: "Ne", color: "#5a86ff", size: 12.5, orbit: 0.89, outer: true,  note: "Farthest major planet, taking 165 Earth years per orbit."},
  {name: "Pluto",   short: "Pl", color: "#b6a596", size: 7.5, orbit: 0.96, outer: true,  dwarf: true, note: "Largest known inner Kuiper Belt dwarf planet (dashed tilted orbit)."}
];
const GALACTIC_CENTER_ELON = 266.85; // Approximate ecliptic longitude of Sagittarius A*.
const solarAngleDiff = (a, b) => {
  const d = Math.abs(((a - b) % 360 + 360) % 360);
  return d > 180 ? 360 - d : d;
};
const normDeg = d => ((d % 360) + 360) % 360;

/** Heliocentric ecliptic longitudes and distances for all modeled bodies at `date`. */
function solarPositions(date) {
  const A = Astronomy;
  const out = {};
  for (const b of solarBodies) {
    const v = A.HelioVector(b.name, date);
    const ec = A.Ecliptic(v);
    out[b.name] = {elon: normDeg(ec.elon), elat: ec.elat, dist: Math.hypot(v.x, v.y, v.z)};
  }
  const moon = A.EclipticGeoMoon(date);
  return {bodies: out, moonLon: normDeg(moon.lon)};
}

/** Smallest circular arc covering a set of longitudes (degrees). */
function minArc(lons) {
  const sorted = lons.map(normDeg).sort((a, b) => a - b);
  let bestSpan = 360, bestStart = 0;
  for (let i = 0; i < sorted.length; i++) {
    const next = i === sorted.length - 1 ? sorted[0] + 360 : sorted[i + 1];
    const gap = next - sorted[i];
    const span = 360 - gap;
    if (span < bestSpan) {
      bestSpan = span;
      bestStart = i === sorted.length - 1 ? sorted[0] : sorted[i + 1];
    }
  }
  return {start: bestStart, span: bestSpan};
}

/** Active colored alignment lines for the selected date. */
function activeSolarAlignments(pos) {
  const b = pos.bodies, earth = b.Earth.elon;
  const lines = [];
  // 1. Sun-Earth-Planet (opposition / inferior conjunction) in mint (#6ff2ac)
  for (const p of solarBodies) {
    if (p.name === "Earth") continue;
    const diff = solarAngleDiff(earth, b[p.name].elon);
    if (diff <= 6) {
      lines.push({
        kind: "earth",
        color: "#6ff2ac",
        angle: b[p.name].elon,
        bodies: ["Earth", p.name],
        outer: p.outer,
        diff,
        label: p.outer ? "Sun–Earth–" + p.name + " opposition" : "Sun–" + p.name + "–Earth lineup"
      });
    }
  }
  // 2. Planet-Planet heliocentric conjunctions (same side of Sun) in gold (#ffd27a)
  const nonEarth = solarBodies.filter(x => x.name !== "Earth");
  for (let i = 0; i < nonEarth.length; i++) {
    for (let j = i + 1; j < nonEarth.length; j++) {
      const p1 = nonEarth[i].name, p2 = nonEarth[j].name;
      const diff = solarAngleDiff(b[p1].elon, b[p2].elon);
      if (diff <= 5) {
        lines.push({
          kind: "pair",
          color: "#ffd27a",
          angle: normDeg(b[p1].elon + (((b[p2].elon - b[p1].elon + 540) % 360) - 180) / 2),
          bodies: [p1, p2],
          diff,
          label: p1 + " & " + p2 + " aligned"
        });
      }
    }
  }
  // 3. Planet cluster / wedge among the 5 bright naked-eye planets
  const bright = ["Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
  const arc = minArc(bright.map(n => b[n].elon));
  let cluster = null;
  if (arc.span <= 115) {
    cluster = {color: "#8fc4ff", start: arc.start, span: arc.span, bodies: bright, label: "All 5 bright planets inside " + Math.round(arc.span) + "°"};
  }
  return {lines, cluster};
}

/** Computes upcoming Earth lineups, rare planet-planet alignments, and tightest 5-planet cluster over 24 months. */
function upcomingSolarAlignments(nowMs) {
  const A = Astronomy;
  const startDate = new Date(nowMs);
  const horizonMs = nowMs + 730 * 86400000;
  const items = [];

  // 1. Exact Earth oppositions & inferior conjunctions via SearchRelativeLongitude
  for (const p of solarBodies) {
    if (p.name === "Earth") continue;
    let cursor = startDate;
    for (let n = 0; n < 4; n++) {
      const hit = A.SearchRelativeLongitude(p.name, 0, cursor);
      if (!hit || +hit.date > horizonMs) break;
      const ms = +hit.date;
      if (ms >= nowMs - 86400000) {
        items.push({
          kind: "earth",
          color: "#6ff2ac",
          time: ms,
          title: p.outer ? p.name + " opposition" : p.name + " inferior conjunction",
          detail: p.outer ? "Sun–Earth–" + p.name + " lined up (closest & brightest)" : "Sun–" + p.name + "–Earth lined up",
          bodies: ["Earth", p.name],
          fact: p.note
        });
      }
      cursor = new Date(ms + 45 * 86400000);
    }
  }

  // 2. Planet-planet heliocentric alignments (skip Mercury pairs to avoid noise)
  const majors = ["Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"];
  const stepDays = 4;
  const samples = [];
  for (let d = 0; d <= 730; d += stepDays) {
    const ms = nowMs + d * 86400000;
    const dt = new Date(ms);
    const lons = {};
    for (const name of majors) lons[name] = normDeg(A.Ecliptic(A.HelioVector(name, dt)).elon);
    // Also sample Mercury only for bright 5-planet cluster detection
    const mercLon = normDeg(A.Ecliptic(A.HelioVector("Mercury", dt)).elon);
    samples.push({ms, lons, arc5: minArc([mercLon, lons.Venus, lons.Mars, lons.Jupiter, lons.Saturn])});
  }

  const signedDiff = (a, b) => ((a - b + 540) % 360) - 180;
  for (let i = 0; i < majors.length; i++) {
    for (let j = i + 1; j < majors.length; j++) {
      const a = majors[i], b = majors[j];
      let lastHit = 0;
      for (let k = 1; k < samples.length; k++) {
        const d0 = signedDiff(samples[k - 1].lons[a], samples[k - 1].lons[b]);
        const d1 = signedDiff(samples[k].lons[a], samples[k].lons[b]);
        if (Math.abs(d0) < 35 && Math.abs(d1) < 35 && ((d0 <= 0 && d1 >= 0) || (d0 >= 0 && d1 <= 0))) {
          const frac = Math.abs(d0) / (Math.abs(d0) + Math.abs(d1) || 1);
          const hitMs = Math.round(samples[k - 1].ms + frac * (samples[k].ms - samples[k - 1].ms));
          if (hitMs >= nowMs && hitMs - lastHit > 30 * 86400000) {
            lastHit = hitMs;
            items.push({
              kind: "pair",
              color: "#ffd27a",
              time: hitMs,
              title: a + " & " + b + " lineup",
              detail: "Same side of the Sun (heliocentric conjunction)",
              bodies: [a, b],
              fact: "From above the solar system, " + a + " and " + b + " line up along the same radial ray from the Sun."
            });
          }
        }
      }
    }
  }

  // 3. Tightest 5-bright-planet heliocentric cluster in the next 24 months
  let best = samples[0];
  for (const s of samples) if (s.arc5.span < best.arc5.span) best = s;
  if (best && best.arc5.span <= 115) {
    items.push({
      kind: "cluster",
      color: "#8fc4ff",
      time: best.ms,
      title: "5-planet cluster (" + Math.round(best.arc5.span) + "° arc)",
      detail: "Mercury, Venus, Mars, Jupiter & Saturn grouped together",
      bodies: ["Mercury", "Venus", "Mars", "Jupiter", "Saturn"],
      fact: "All five naked-eye planets gather on one side of the Sun inside a " + Math.round(best.arc5.span) + "° wedge."
    });
  }

  return items.sort((a, b) => a.time - b.time);
}


/** Label drawn inside a planet: full name when it fits the circle, else unique initials. */
function solarLabelFor(body, radius, measure) {
  // Full name only if it fits at a readable size; otherwise unique initials.
  let fontPx = Math.min(13, radius * 0.72);
  while (fontPx > 8 && measure(body.name, fontPx) > radius * 1.72) fontPx -= 0.5;
  if (fontPx >= 8 && measure(body.name, fontPx) <= radius * 1.72) return {text: body.name, fontPx};
  return {text: body.short, fontPx: Math.max(7, Math.min(12, radius * 0.95))};
}
/** Readable text color (dark or white) for a planet fill color. */
function solarLabelColor(hex) {
  const n = parseInt(hex.slice(1), 16);
  const lum = (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.55 ? "#17233a" : "#ffffff";
}
/** Days advanced per animation tick at a speed multiplier (1x = 2 days/tick). */
function solarSpeedStep(speed) {
  const v = Number(speed);
  return 2 * (Number.isFinite(v) && v > 0 ? v : 1);
}
/** Day offset from base for an ISO yyyy-mm-dd date, or null when invalid. */
function solarOffsetForDate(baseMs, iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  if (!m) return null;
  const target = Date.UTC(+m[1], +m[2] - 1, +m[3], 12);
  const base = new Date(baseMs);
  const baseDay = Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), 12);
  return Math.round((target - baseDay) / 86400000);
}

// Deterministic seeded dust rings for Asteroid Belt and Kuiper Belt
function buildBelt(count, rMin, rMax, seed) {
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  const pts = [];
  for (let i = 0; i < count; i++) {
    pts.push({a: rnd() * Math.PI * 2, r: rMin + rnd() * (rMax - rMin), size: 0.7 + rnd() * 1.1, alpha: 0.25 + rnd() * 0.4});
  }
  return pts;
}
const asteroidBelt = buildBelt(150, 0.455, 0.505, 4219);
const kuiperBelt = buildBelt(110, 0.92, 0.99, 8831);

let solarReady = false, solarBaseMs = Date.now(), solarDayOffset = 0, solarTimer = null;
let solarUpcoming = [], solarFocusKey = null, solarSpeed = 1;

function solarDate() {
  return new Date(solarBaseMs + solarDayOffset * 86400000);
}

/** Canvas + geometry for one solar frame, or null when not drawable yet. */
function solarFrame() {
  const canvas = el("solar-canvas");
  if (!canvas || typeof Astronomy === "undefined") return null;
  const rect = canvas.getBoundingClientRect();
  const cssSize = Math.max(280, Math.min(560, Math.round(rect.width || 360)));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== cssSize * dpr || canvas.height !== cssSize * dpr) {
    canvas.width = cssSize * dpr;
    canvas.height = cssSize * dpr;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cx = cssSize / 2, cy = cssSize / 2, maxR = cssSize * 0.44;
  ctx.clearRect(0, 0, cssSize, cssSize);
  // Map ecliptic longitude counter-clockwise starting from the right (0° = +x)
  const pt = (deg, orbitFrac) => {
    const rad = -deg * Math.PI / 180;
    const r = orbitFrac * maxR;
    return [cx + Math.cos(rad) * r, cy + Math.sin(rad) * r];
  };
  return {ctx, cx, cy, maxR, cssSize, pt};
}

function drawSolarBackdrop({ctx, cx, cy, maxR}) {
  const bg = ctx.createRadialGradient(cx, cy, 4, cx, cy, maxR * 1.14);
  bg.addColorStop(0, "rgba(255, 200, 90, 0.16)");
  bg.addColorStop(0.25, "rgba(22, 37, 60, 0.25)");
  bg.addColorStop(1, "rgba(6, 12, 24, 0.65)");
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(cx, cy, maxR * 1.12, 0, Math.PI * 2);
  ctx.fill();
}

function drawSolarClusterWedge({ctx, cx, cy, maxR}, cluster) {
  if (!cluster) return;
  const a1 = -cluster.start * Math.PI / 180;
  const a2 = -(cluster.start + cluster.span) * Math.PI / 180;
  ctx.fillStyle = "rgba(143, 196, 255, 0.14)";
  ctx.strokeStyle = "rgba(143, 196, 255, 0.45)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, 0.60 * maxR, a1, a2, true);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawSolarBelts({ctx, cx, cy, maxR}) {
  for (const d of asteroidBelt) {
    ctx.fillStyle = "rgba(195, 205, 220, " + d.alpha.toFixed(2) + ")";
    ctx.fillRect(cx + Math.cos(d.a) * d.r * maxR, cy + Math.sin(d.a) * d.r * maxR, d.size, d.size);
  }
  for (const d of kuiperBelt) {
    ctx.fillStyle = "rgba(155, 180, 215, " + (d.alpha * 0.55).toFixed(2) + ")";
    ctx.fillRect(cx + Math.cos(d.a) * d.r * maxR, cy + Math.sin(d.a) * d.r * maxR, d.size, d.size);
  }
}

function drawSolarOrbitRings({ctx, cx, cy, maxR}) {
  for (const b of solarBodies) {
    ctx.strokeStyle = b.name === "Earth" ? "rgba(92, 184, 255, 0.35)" : "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = b.name === "Earth" ? 1.2 : 0.8;
    ctx.setLineDash(b.dwarf ? [3, 4] : []);
    ctx.beginPath();
    ctx.arc(cx, cy, b.orbit * maxR, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

function drawSolarGalacticMarker({ctx, pt}) {
  const [gx, gy] = pt(GALACTIC_CENTER_ELON, 1.07);
  ctx.fillStyle = "#b8a6ff";
  ctx.font = "600 9px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("Galactic ctr", gx, gy);
}

function drawSolarAlignmentLines({ctx, cx, cy, pt}, lines) {
  for (const ln of lines) {
    const endOrbit = Math.max(...ln.bodies.map(n => solarBodies.find(b => b.name === n).orbit));
    const [x2, y2] = pt(ln.angle, Math.min(1.03, endOrbit + 0.05));
    const exact = ln.diff <= 1.8;
    ctx.save();
    ctx.strokeStyle = ln.color;
    ctx.lineWidth = exact ? 2.8 : 1.7;
    ctx.globalAlpha = exact ? 0.95 : 0.72;
    if (ln.kind === "pair") ctx.setLineDash([5, 4]);
    ctx.shadowColor = ln.color;
    ctx.shadowBlur = exact ? 10 : 4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawSolarSun({ctx, cx, cy}) {
  const sunGlow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 18);
  sunGlow.addColorStop(0, "#fff6c2");
  sunGlow.addColorStop(0.35, "#ffcb47");
  sunGlow.addColorStop(1, "rgba(255, 165, 30, 0)");
  ctx.fillStyle = sunGlow;
  ctx.beginPath();
  ctx.arc(cx, cy, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffe06e";
  ctx.beginPath();
  ctx.arc(cx, cy, 7.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawSolarPlanetRing(ctx, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.45);
  ctx.strokeStyle = "rgba(232, 210, 156, 0.85)";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.85, r * 0.62, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawSolarPlanetLabel(ctx, body, spot) {
  const {x, y, r} = spot;
  const label = solarLabelFor(body, r, (text, px) => {
    ctx.font = "700 " + px + "px system-ui, sans-serif";
    return ctx.measureText(text).width;
  });
  ctx.font = "700 " + label.fontPx + "px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = solarLabelColor(body.color);
  ctx.fillText(label.text, x, y + 0.5);
}

/** One planet with ring/Moon when applicable and its inside label. */
function drawSolarPlanet(frame, body, pos, planetScale) {
  const {ctx, pt} = frame;
  const [x, y] = pt(pos.bodies[body.name].elon, body.orbit);
  const r = body.size * planetScale;
  if (body.ring) drawSolarPlanetRing(ctx, x, y, r);
  ctx.fillStyle = body.color;
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (body.name === "Earth") {
    const mRad = -pos.moonLon * Math.PI / 180;
    ctx.fillStyle = "#e6eef8";
    ctx.beginPath();
    ctx.arc(x + Math.cos(mRad) * (r + 6), y + Math.sin(mRad) * (r + 6), 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  drawSolarPlanetLabel(ctx, body, {x, y, r});
}

function drawSolarPlanets(frame, pos) {
  const planetScale = Math.max(0.72, Math.min(1.15, frame.cssSize / 480));
  for (const b of solarBodies) drawSolarPlanet(frame, b, pos, planetScale);
}

/** Status readout for the selected date. */
function updateSolarReadout(date, align) {
  const dateLabel = el("solar-date");
  if (dateLabel) {
    const dayStr = date.toLocaleDateString("en-US", {timeZone: zone, month: "short", day: "numeric", year: "numeric"});
    const rounded = Math.round(solarDayOffset);
    const delta = rounded === 0 ? "Today" : rounded > 0 ? "+" + rounded + "d" : rounded + "d";
    dateLabel.textContent = dayStr + " (" + delta + ")";
  }
  const activeBox = el("solar-active");
  if (activeBox) {
    const msgs = align.lines.map(l => l.label + " (" + l.diff.toFixed(1) + "°)");
    if (align.cluster) msgs.push(align.cluster.label);
    activeBox.textContent = msgs.length ? msgs.join(" · ") : "No tight alignment on this date — tap a date below or drag the slider.";
  }
}

function drawSolar() {
  const frame = solarFrame();
  if (!frame) return;
  const date = solarDate();
  const pos = solarPositions(date);
  const align = activeSolarAlignments(pos);
  drawSolarBackdrop(frame);
  drawSolarClusterWedge(frame, align.cluster);
  drawSolarBelts(frame);
  drawSolarOrbitRings(frame);
  drawSolarGalacticMarker(frame);
  drawSolarAlignmentLines(frame, align.lines);
  drawSolarSun(frame);
  drawSolarPlanets(frame, pos);
  updateSolarReadout(date, align);
}

function stopSolarPlay() {
  if (solarTimer) {
    clearInterval(solarTimer);
    solarTimer = null;
  }
  const btn = el("solar-play");
  if (btn) btn.textContent = "Play";
}

function setSolarOffset(days) {
  solarDayOffset = Math.max(-3650, Math.min(3650, Number(days) || 0));
  const slider = el("solar-slider");
  if (slider) slider.value = String(solarDayOffset);
  drawSolar();
}

function renderSolarList() {
  const listEl = el("solar-list");
  if (!listEl) return;
  const fmt = ms => new Date(ms).toLocaleDateString("en-US", {timeZone: zone, month: "short", day: "numeric", year: "numeric"});
  const rows = solarUpcoming.slice(0, 12).map((item, idx) => {
    const key = item.kind + ":" + item.time + ":" + idx;
    const btn = part("button", "", "solar-item " + item.kind + (solarFocusKey === key ? " active" : ""));
    const left = part("div", "");
    left.append(part("b", item.title), part("small", item.detail));
    const days = Math.round((item.time - solarBaseMs) / 86400000);
    const right = part("span", fmt(item.time) + (days === 0 ? " · Today" : days > 0 ? " · in " + days + "d" : ""));
    btn.append(left, right);
    btn.onclick = () => {
      stopSolarPlay();
      solarFocusKey = key;
      setSolarOffset(days);
      renderSolarList();
      el("solar-canvas")?.scrollIntoView({behavior: "smooth", block: "center"});
    };
    return btn;
  });
  listEl.replaceChildren(...rows);
}

function ensureSolar() {
  const box = el("solar-body");
  if (!box || typeof Astronomy === "undefined") return;
  if (!solarReady) {
    solarReady = true;
    solarBaseMs = Date.now();
    solarUpcoming = upcomingSolarAlignments(solarBaseMs);

    const wrap = part("div", "", "solar-wrap");
    const canvas = document.createElement("canvas");
    canvas.id = "solar-canvas";
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "Interactive top-down solar system model. Planets labeled inside: " + solarBodies.map(b => b.short + " " + b.name).join(", "));
    canvas.title = solarBodies.map(b => b.short + " = " + b.name).join(" · ");
    wrap.append(canvas);

    const readout = part("div", "", "solar-readout");
    const dateEl = part("strong", "");
    dateEl.id = "solar-date";
    const activeEl = part("small", "");
    activeEl.id = "solar-active";
    readout.append(dateEl, activeEl);

    const slider = document.createElement("input");
    slider.id = "solar-slider";
    slider.type = "range";
    slider.min = "-730";
    slider.max = "1825";
    slider.value = "0";
    slider.setAttribute("aria-label", "Solar system date offset in days");
    slider.oninput = () => { stopSolarPlay(); solarFocusKey = null; setSolarOffset(Number(slider.value)); renderSolarList(); };

    const controls = part("div", "", "solar-controls");
    const back = part("button", "−1M");
    const today = part("button", "Today", "main");
    const fwd = part("button", "+1M");
    const play = part("button", "Play");
    play.id = "solar-play";
    back.onclick = () => { stopSolarPlay(); solarFocusKey = null; setSolarOffset(solarDayOffset - 30); renderSolarList(); };
    today.onclick = () => { stopSolarPlay(); solarFocusKey = null; setSolarOffset(0); renderSolarList(); };
    fwd.onclick = () => { stopSolarPlay(); solarFocusKey = null; setSolarOffset(solarDayOffset + 30); renderSolarList(); };
    play.onclick = () => {
      if (solarTimer) return stopSolarPlay();
      play.textContent = "Pause";
      solarTimer = setInterval(() => {
        if (solarDayOffset >= 3650) return stopSolarPlay();
        setSolarOffset(solarDayOffset + solarSpeedStep(solarSpeed));
      }, 60);
    };
    controls.append(back, today, fwd, play);


    const speedRow = part("div", "", "solar-jump");
    const speedLabel = part("label", "Speed");
    const speedSel = document.createElement("select");
    speedSel.id = "solar-speed";
    speedSel.setAttribute("aria-label", "Animation speed");
    for (const v of [0.25, 1, 4, 16]) {
      const opt = document.createElement("option");
      opt.value = String(v);
      opt.textContent = v + "×";
      if (v === 1) opt.selected = true;
      speedSel.append(opt);
    }
    speedSel.onchange = () => { solarSpeed = Number(speedSel.value); };
    speedLabel.append(speedSel);
    const pauseBtn = part("button", "Pause");
    pauseBtn.onclick = () => stopSolarPlay();
    speedRow.append(speedLabel, pauseBtn);

    const jumpRow = part("div", "", "solar-jump");
    const daysInput = document.createElement("input");
    daysInput.id = "solar-jump-days";
    daysInput.type = "number";
    daysInput.placeholder = "Days ±";
    daysInput.setAttribute("aria-label", "Jump forward or back this many days");
    const daysGo = part("button", "Go days");
    daysGo.onclick = () => {
      const n = Number(daysInput.value);
      if (!Number.isFinite(n) || daysInput.value === "") return;
      stopSolarPlay(); solarFocusKey = null;
      setSolarOffset(solarDayOffset + n); renderSolarList();
    };
    const dateInput = document.createElement("input");
    dateInput.id = "solar-jump-date";
    dateInput.type = "date";
    dateInput.setAttribute("aria-label", "Jump to date");
    const dateGo = part("button", "Go date");
    dateGo.onclick = () => {
      const off = solarOffsetForDate(solarBaseMs, dateInput.value);
      if (off === null) return;
      stopSolarPlay(); solarFocusKey = null;
      setSolarOffset(off); renderSolarList();
    };
    const resetBtn = part("button", "Reset to today", "main");
    resetBtn.onclick = () => { stopSolarPlay(); solarFocusKey = null; setSolarOffset(0); renderSolarList(); };
    jumpRow.append(daysInput, daysGo, dateInput, dateGo, resetBtn);

    const legend = part("div", "", "solar-legend");
    for (const [cls, txt] of [["earth", "Earth–Sun lineup"], ["pair", "Planet–planet"], ["cluster", "5-planet cluster"]]) {
      const chip = part("span", txt);
      chip.prepend(part("i", "", cls));
      legend.append(chip);
    }

    const head = part("h3", "Key alignment dates (tap to jump)", "subhead");
    const list = part("div", "");
    list.id = "solar-list";

    const note = part("small", "Top-down ecliptic view · angles to scale · sizes & orbit spacing compressed. Me Mercury · Ve Venus · Ea Earth/Moon · Ma Mars · Ju Jupiter · Sa Saturn · Ur Uranus · Ne Neptune · Pl Pluto. Includes Asteroid & Kuiper belts and Galactic center direction.", "note");
    box.replaceChildren(wrap, readout, slider, controls, speedRow, jumpRow, legend, head, list, note);
    renderSolarList();
    window.addEventListener("resize", () => { if (solarReady && !el("solar").hidden) drawSolar(); });
  }
  requestAnimationFrame(drawSolar);
}
