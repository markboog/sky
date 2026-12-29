const RED_MOON_ANCHOR = "2026-08-01";
const RED_MOON_INTERVAL_DAYS = 25.5;
const RED_MOON_WARNING_DAYS = 4;

function redMoon(today) {
  const [year, month, day] = RED_MOON_ANCHOR.split("-").map(Number);
  const anchor = Date.UTC(year, month - 1, day) / 86400000;
  const localDay = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / 86400000;
  const cycle = Math.ceil((localDay - anchor) / RED_MOON_INTERVAL_DAYS);
  const target = anchor + Math.floor(cycle * RED_MOON_INTERVAL_DAYS);
  const days = target - RED_MOON_WARNING_DAYS - localDay;
  const line = document.getElementById("red-moon");
  line.classList.toggle("rising", days <= 0);
  line.textContent = days <= 0 ? "🔴🌙 Red Moon Rising" : `🌑 Red moon in ${days}d`;
  line.hidden = false;
}

if (!window.SkyAndroid) {
  const update = () => redMoon(new Date());
  update();
  setInterval(update, 60000);
  window.addEventListener("pageshow", update);
  document.addEventListener("visibilitychange", update);
}
