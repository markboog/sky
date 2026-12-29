const RED_MOON_ANCHOR = "2026-08-01";
const RED_MOON_INTERVAL_DAYS = 25.5;
const RED_MOON_WARNING_DAYS = 4;

function redMoonState(today, dates) {
  const [year, month, day] = RED_MOON_ANCHOR.split("-").map(Number);
  const fallback = Date.UTC(year, month - 1, day) / 86400000;
  const sorted = dates.slice().sort((a,b)=>a-b).filter((d,i,a)=>!i || d!==a[i-1]);
  const past = sorted.filter(d=>d<=today);
  const future = sorted.filter(d=>d>today);
  const gaps = [];
  for (let i=past.length-1; i>0 && gaps.length<12; i--) {
    const gap = past[i]-past[i-1];
    if (gap>=20 && gap<=35) gaps.push(gap);
  }
  gaps.sort((a,b)=>a-b);
  const mid = Math.floor(gaps.length/2);
  const median = (gaps[mid]+gaps[Math.floor((gaps.length-1)/2)])/2;
  const interval = gaps.length<3 ? RED_MOON_INTERVAL_DAYS : Math.max(21,Math.min(35,median));
  const anchor = past.length ? past[past.length-1] : fallback;
  const cycle = Math.ceil((today-anchor)/interval);
  const target = future.length ? future[0] : anchor+Math.floor(cycle*interval);
  return {anchor,interval,target,futureCount:future.length,days:target-RED_MOON_WARNING_DAYS-today};
}

function showRedMoon(days, known) {
  const line = document.getElementById("red-moon");
  line.classList.toggle("rising", days<=0);
  const relative = offset => offset === 0 ? "today" : offset === 1 ? "tomorrow" : `in ${offset} days`;
  const date = offset => {
    const local = new Date();
    local.setHours(12,0,0,0);
    local.setDate(local.getDate()+offset);
    return local.toLocaleDateString("en-US",{weekday:"long",month:"short",day:"numeric"});
  };
  const remaining = days + RED_MOON_WARNING_DAYS;
  const headline = days<=0 ? "🔴🌙 Red Moon Rising" : `🌑 Red moon ${relative(days)} · ${date(days)}`;
  const detail = document.createElement("span");
  detail.className = "red-moon-date";
  detail.textContent = `Target ${date(remaining)} · ${relative(remaining)}`;
  line.replaceChildren(headline + (known ? " •" : ""),detail);
  line.hidden = false;
}

function redMoon(today) {
  const localDay = Date.UTC(today.getFullYear(),today.getMonth(),today.getDate())/86400000;
  showRedMoon(redMoonState(localDay,[]).days,false);
}

if (typeof window !== "undefined") {
  const update = () => {
    if (window.SkyAndroid && window.SkyAndroid.redMoon) window.SkyAndroid.redMoon();
    else redMoon(new Date());
  };
  update();
  setInterval(update,60000);
  window.addEventListener("pageshow",update);
  document.addEventListener("visibilitychange",()=>{if (!document.hidden) update();});
}
