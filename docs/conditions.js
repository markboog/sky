// Local outdoor conditions, Open-Meteo air quality, and transparent 0-10 Outdoor & Sky ratings.
const aqiCacheKey = p => "aq:" + p.lat + "," + p.lon;
const aqiLabel = v => v <= 50 ? "Good" : v <= 100 ? "Moderate" : v <= 150 ? "Sensitive groups" : v <= 200 ? "Unhealthy" : v <= 300 ? "Very unhealthy" : "Hazardous";
const uvLabel = v => v < 3 ? "Low" : v < 6 ? "Moderate" : v < 8 ? "High" : v < 11 ? "Very high" : "Extreme";
const dewLabel = v => v < 40 ? "Crisp & dry" : v < 55 ? "Comfortable" : v < 60 ? "Pleasant" : v < 65 ? "Slightly humid" : v < 72 ? "Muggy" : "Oppressive";
const ratingWord = score => score >= 9 ? "Ideal" : score >= 7.5 ? "Great" : score >= 6 ? "Good" : score >= 4.5 ? "Fair" : score >= 2.5 ? "Poor" : "Terrible";
const ratingBand = score => score >= 7.5 ? "great" : score >= 5.5 ? "fair" : score >= 3 ? "poor" : "bad";

function peakPollen(aq) {
  if (!aq) return null;
  const values = [aq.alder_pollen, aq.birch_pollen, aq.grass_pollen, aq.mugwort_pollen, aq.olive_pollen, aq.ragweed_pollen]
    .filter(v => typeof v === "number" && Number.isFinite(v));
  return values.length ? Math.max(...values) : null;
}

/** Transparent 0-10 rating for being outside right now. */
function rateOutdoor(current, aq, daily) {
  const c = current || {}, factors = [];
  let score = 10;
  const add = (label, value, delta, reason) => {
    score += delta;
    factors.push({label, value, delta: Math.round(delta * 10) / 10, reason});
  };
  if (typeof c.apparent_temperature === "number") {
    const f = c.apparent_temperature, rf = Math.round(f) + "°";
    if (f < 20) add("Feels like", rf, -5.5, "bitter cold (" + rf + ")");
    else if (f > 100) add("Feels like", rf, -5.5, "extreme heat (" + rf + ")");
    else if (f < 35) add("Feels like", rf, -4, "freezing chill (" + rf + ")");
    else if (f > 92) add("Feels like", rf, -4, "dangerous heat (" + rf + ")");
    else if (f < 50) add("Feels like", rf, -2.5, "chilly (" + rf + ")");
    else if (f > 85) add("Feels like", rf, -2.5, "hot (" + rf + ")");
    else if (f < 60) add("Feels like", rf, -1, "cool (" + rf + ")");
    else if (f > 78) add("Feels like", rf, -1, "warm (" + rf + ")");
    else add("Feels like", rf, 0, "comfortable temperature (" + rf + ")");
  }
  if (typeof c.weather_code === "number") {
    const code = c.weather_code;
    if (code >= 95) add("Weather", weatherCode(code), -5, "thunderstorms");
    else if ([56,57,66,67].includes(code)) add("Weather", weatherCode(code), -4.5, "freezing rain or sleet");
    else if ([65,75,82,86].includes(code)) add("Weather", weatherCode(code), -3.5, "heavy " + weatherCode(code).toLowerCase());
    else if ([61,63,71,73,77,80,81,85].includes(code)) add("Weather", weatherCode(code), -2.5, weatherCode(code).toLowerCase());
    else if (code >= 51 && code <= 55) add("Weather", weatherCode(code), -1.2, weatherCode(code).toLowerCase());
    else if (code === 45 || code === 48) add("Weather", weatherCode(code), -1.2, weatherCode(code).toLowerCase());
    else if (c.cloud_cover >= 90) add("Weather", weatherCode(code), -0.4, "overcast skies");
    else add("Weather", weatherCode(code), 0, weatherCode(code).toLowerCase());
  }
  if (typeof c.wind_speed_10m === "number") {
    const wind = c.wind_speed_10m, gust = typeof c.wind_gusts_10m === "number" ? c.wind_gusts_10m : wind;
    const eff = Math.max(wind, gust * 0.75);
    const val = Math.round(wind) + (gust > wind + 4 ? " (gusts " + Math.round(gust) + ")" : "") + " mph";
    if (eff > 40) add("Wind", val, -3.5, "high wind (" + Math.round(gust) + " mph gusts)");
    else if (eff > 30) add("Wind", val, -2.5, "very gusty (" + Math.round(gust) + " mph gusts)");
    else if (eff > 20) add("Wind", val, -1.5, "breezy (" + Math.round(gust) + " mph gusts)");
    else if (eff > 12) add("Wind", val, -0.6, "moderate breeze");
    else add("Wind", val, 0, "calm wind");
  }
  if (aq && typeof aq.us_aqi === "number") {
    const aqi = Math.round(aq.us_aqi), lbl = aqiLabel(aqi);
    if (aqi > 200) add("Air quality", aqi + " · " + lbl, -6, "hazardous air (AQI " + aqi + ")");
    else if (aqi > 150) add("Air quality", aqi + " · " + lbl, -4.5, "unhealthy air (AQI " + aqi + ")");
    else if (aqi > 100) add("Air quality", aqi + " · " + lbl, -2.8, "poor air for sensitive groups (AQI " + aqi + ")");
    else if (aqi > 50) add("Air quality", aqi + " · " + lbl, -0.8, "moderate air quality (AQI " + aqi + ")");
    else add("Air quality", aqi + " · " + lbl, 0, "clean air (AQI " + aqi + ")");
  }
  if (typeof c.dew_point_2m === "number") {
    const dp = Math.round(c.dew_point_2m), lbl = dewLabel(dp);
    if (dp >= 72) add("Dew point", dp + "° · " + lbl, -2, "oppressive humidity");
    else if (dp >= 65) add("Dew point", dp + "° · " + lbl, -1, "muggy air");
    else if (dp >= 60) add("Dew point", dp + "° · " + lbl, -0.3, "slightly humid");
    else add("Dew point", dp + "° · " + lbl, 0, lbl.toLowerCase());
  }
  const uv = typeof c.uv_index === "number" ? c.uv_index : (typeof aq?.uv_index === "number" ? aq.uv_index : null);
  if (uv !== null) {
    const lbl = uvLabel(uv), val = uv.toFixed(1).replace(/\.0$/, "") + " · " + lbl;
    if (uv >= 11) add("UV index", val, -2, "extreme UV");
    else if (uv >= 8) add("UV index", val, -1.2, "very high UV");
    else if (uv >= 6) add("UV index", val, -0.5, "high UV");
    else add("UV index", val, 0, lbl.toLowerCase() + " UV");
  } else if (typeof daily?.uv_index_max?.[0] === "number") {
    const maxUv = daily.uv_index_max[0];
    factors.push({label: "Peak UV today", value: Math.round(maxUv) + " · " + uvLabel(maxUv), delta: 0, reason: "daily max UV"});
  }
  if (typeof c.visibility === "number") {
    const mi = c.visibility / 1609.344;
    const val = mi >= 10 ? Math.round(mi) + " mi" : mi.toFixed(1) + " mi";
    if (mi < 1) add("Visibility", val, -2, "very low visibility (" + val + ")");
    else if (mi < 3) add("Visibility", val, -1, "hazy visibility (" + val + ")");
    else add("Visibility", val, 0, "clear visibility");
  }
  const pol = peakPollen(aq);
  if (pol !== null) {
    if (pol >= 100) add("Pollen", Math.round(pol) + " grains/m³", -1.5, "high pollen");
    else if (pol >= 30) add("Pollen", Math.round(pol) + " grains/m³", -0.7, "moderate pollen");
    else add("Pollen", Math.round(pol) + " grains/m³", 0, "low pollen");
  }
  const finalScore = Math.max(0, Math.min(10, Math.round(score)));
  const drags = factors.filter(f => f.delta < -0.3).sort((a, b) => a.delta - b.delta).slice(0, 3).map(f => f.reason);
  const goods = factors.filter(f => f.delta === 0 && (f.label === "Air quality" || f.label === "Feels like" || f.label === "Weather" || f.label === "Wind")).map(f => f.reason);
  const word = ratingWord(finalScore);
  let summary;
  if (drags.length && goods.length) summary = "Held back by " + joinList(drags) + "; plus " + goods[0] + ".";
  else if (drags.length) summary = "Held back by " + joinList(drags) + ".";
  else if (goods.length) summary = "Great outside: " + joinList(goods.slice(0, 3)) + ".";
  else summary = "Balanced outdoor conditions.";
  return {score: finalScore, word, band: ratingBand(finalScore), summary, factors};
}

/** Transparent 0-10 rating for stargazing and night-sky viewing. */
function rateSky(current, aq, skyState) {
  const c = current || {}, factors = [];
  let score = 10;
  const add = (label, value, delta, reason) => {
    score += delta;
    factors.push({label, value, delta: Math.round(delta * 10) / 10, reason});
  };
  if (typeof c.cloud_cover === "number") {
    const cc = Math.round(c.cloud_cover);
    if (cc >= 90) add("Cloud cover", cc + "%", -6, "overcast skies (" + cc + "%)");
    else if (cc >= 70) add("Cloud cover", cc + "%", -4, "mostly cloudy (" + cc + "%)");
    else if (cc >= 40) add("Cloud cover", cc + "%", -2, "partly cloudy (" + cc + "%)");
    else if (cc >= 20) add("Cloud cover", cc + "%", -0.8, "a few clouds (" + cc + "%)");
    else add("Cloud cover", cc + "%", 0, "clear skies (" + cc + "%)");
  }
  if (typeof skyState?.light === "number") {
    const ml = skyState.light;
    if (ml >= 85) add("Moonlight", ml + "% lit", -2.2, "bright moon (" + ml + "% lit)");
    else if (ml >= 55) add("Moonlight", ml + "% lit", -1.2, "moonlight (" + ml + "% lit)");
    else if (ml >= 30) add("Moonlight", ml + "% lit", -0.5, "moderate moonlight");
    else add("Moonlight", ml + "% lit", 0, "dark moon (" + ml + "% lit)");
  }
  if (typeof c.weather_code === "number" && (c.weather_code >= 51 || c.weather_code === 45 || c.weather_code === 48)) {
    add("Conditions", weatherCode(c.weather_code), -3.5, weatherCode(c.weather_code).toLowerCase());
  }
  if (typeof c.visibility === "number") {
    const mi = c.visibility / 1609.344;
    if (mi < 3) add("Visibility", mi.toFixed(1) + " mi", -2, "poor visibility");
    else if (mi < 7) add("Visibility", mi.toFixed(1) + " mi", -0.7, "hazy air");
    else add("Visibility", Math.round(mi) + " mi", 0, "crisp transparency");
  }
  if (aq && typeof aq.pm2_5 === "number") {
    const pm = aq.pm2_5;
    if (pm > 35) add("Smoke / PM2.5", pm.toFixed(1) + " µg/m³", -1.5, "heavy haze or smoke");
    else if (pm > 12) add("Smoke / PM2.5", pm.toFixed(1) + " µg/m³", -0.5, "light haze");
    else add("Smoke / PM2.5", pm.toFixed(1) + " µg/m³", 0, "clean air");
  }
  if (typeof c.wind_gusts_10m === "number" && c.wind_gusts_10m > 25) {
    add("Wind gusts", Math.round(c.wind_gusts_10m) + " mph", -1, "gusty wind (shaky optics)");
  }
  const finalScore = Math.max(0, Math.min(10, Math.round(score)));
  const drags = factors.filter(f => f.delta < -0.3).sort((a, b) => a.delta - b.delta).slice(0, 3).map(f => f.reason);
  const goods = factors.filter(f => f.delta === 0).map(f => f.reason);
  let summary;
  if (drags.length && goods.length) summary = "Limited by " + joinList(drags) + "; helped by " + goods[0] + ".";
  else if (drags.length) summary = "Limited by " + joinList(drags) + ".";
  else if (goods.length) summary = "Prime viewing: " + joinList(goods.slice(0, 3)) + ".";
  else summary = "Average viewing conditions.";
  return {score: finalScore, word: ratingWord(finalScore), band: ratingBand(finalScore), summary, factors};
}

function joinList(items) {
  if (items.length <= 1) return items[0] || "";
  if (items.length === 2) return items[0] + " and " + items[1];
  return items.slice(0, -1).join(", ") + ", and " + items[items.length - 1];
}

function ratingCard(targetId, rating, detailPairs, extraNote) {
  const box = el(targetId);
  if (!box) return;
  const head = part("div", "", "rating-head");
  const badge = part("div", "", "rating-score " + rating.band);
  badge.append(part("strong", String(rating.score)), part("span", "/ 10"));
  const meta = part("div", "", "rating-meta");
  meta.append(part("b", rating.word), part("p", rating.summary));
  head.append(badge, meta);

  const meterWrap = part("div", "", "rating-meter");
  const track = part("div", "", "rating-bar");
  const dot = part("i", "");
  dot.style.left = (rating.score * 10) + "%";
  track.append(dot);
  const scale = part("div", "", "rating-scale");
  scale.append(part("small", "0 · Worst"), part("small", "5 · Fair"), part("small", "10 · Ideal"));
  meterWrap.append(track, scale);

  const breakdown = part("details", "", "breakdown");
  breakdown.append(part("summary", "Why this rating?"));
  const list = part("div", "", "breakdown-list");
  for (const f of rating.factors) {
    const row = part("div", "", "row");
    const delta = f.delta < 0 ? f.delta.toFixed(1).replace(/\.0$/, "") : "0";
    const right = part("span", f.value + " (" + delta + ")");
    right.className = f.delta < -1.5 ? "bad-txt" : f.delta < 0 ? "warn-txt" : "good-txt";
    row.append(part("span", f.label), right);
    list.append(row);
  }
  breakdown.append(list);

  const nodes = [head, meterWrap];
  if (detailPairs?.length) nodes.push(grid(detailPairs));
  nodes.push(breakdown);
  if (extraNote) nodes.push(part("small", extraNote, "note"));
  box.replaceChildren(...nodes);
}

let currentAq = null;
function renderConditions(weather, skyState) {
  const c = weather?.current, d = weather?.daily;
  const aq = currentAq;
  const outdoor = rateOutdoor(c, aq, d);
  const pressure = typeof c?.surface_pressure === "number" ? (c.surface_pressure * 0.02953).toFixed(2) + " inHg" : null;
  const vis = typeof c?.visibility === "number" ? ((c.visibility / 1609.344) >= 10 ? Math.round(c.visibility / 1609.344) : (c.visibility / 1609.344).toFixed(1)) + " mi" : null;
  const pairs = [
    ["Air quality", aq && typeof aq.us_aqi === "number" ? Math.round(aq.us_aqi) + " · " + aqiLabel(aq.us_aqi) : "Updating…"],
    ["PM2.5", aq && typeof aq.pm2_5 === "number" ? aq.pm2_5.toFixed(1) + " µg/m³" : null],
    ["Ozone (O₃)", aq && typeof aq.ozone === "number" ? Math.round(aq.ozone) + " µg/m³" : null],
    ["NO₂", aq && typeof aq.nitrogen_dioxide === "number" ? Math.round(aq.nitrogen_dioxide) + " µg/m³" : null],
    ["Wind gusts", typeof c?.wind_gusts_10m === "number" ? Math.round(c.wind_gusts_10m) + " mph" : null],
    ["Dew point", typeof c?.dew_point_2m === "number" ? Math.round(c.dew_point_2m) + "° · " + dewLabel(c.dew_point_2m) : null],
    ["Visibility", vis],
    ["Pressure", pressure],
    ["UV index", typeof c?.uv_index === "number" ? c.uv_index.toFixed(1).replace(/\.0$/, "") + " · " + uvLabel(c.uv_index) : (typeof d?.uv_index_max?.[0] === "number" ? Math.round(d.uv_index_max[0]) + " peak · " + uvLabel(d.uv_index_max[0]) : null)],
    ["Pollen", peakPollen(aq) !== null ? Math.round(peakPollen(aq)) + " grains/m³" : "Not reported"]
  ];
  ratingCard("outdoor-body", outdoor, pairs, "Scale: 0 (worst / hazardous) to 10 (ideal outside). Air quality by Open-Meteo.");

  if (skyState) {
    const viewing = rateSky(c, aq, skyState);
    ratingCard("sky-rating-body", viewing, [
      ["Cloud cover", typeof c?.cloud_cover === "number" ? Math.round(c.cloud_cover) + "%" : null],
      ["Moon brightness", skyState.light + "% lit"],
      ["Visibility", vis],
      ["PM2.5 haze", aq && typeof aq.pm2_5 === "number" ? aq.pm2_5.toFixed(1) + " µg/m³" : null]
    ], "Scale: 0 (blocked) to 10 (clear dark skies).");
  }
}

async function loadAirQuality(p) {
  const key = aqiCacheKey(p);
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "null");
    if (saved?.data) {
      currentAq = saved.data;
      if (lastRender) renderConditions(lastRender.weather, lastRender.s);
    }
    if (saved && Date.now() - saved.at < 1800000) return;
  } catch {}
  try {
    const url = "https://air-quality-api.open-meteo.com/v1/air-quality?latitude=" + p.lat + "&longitude=" + p.lon +
      "&current=us_aqi,european_aqi,pm2_5,pm10,ozone,nitrogen_dioxide,uv_index,alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,olive_pollen,ragweed_pollen&timezone=auto";
    const data = await request(url);
    if (!data?.current) return;
    currentAq = data.current;
    try { localStorage.setItem(key, JSON.stringify({at: Date.now(), data: currentAq})); } catch {}
    if (lastRender) renderConditions(lastRender.weather, lastRender.s);
  } catch {}
}
