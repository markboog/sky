const RED_MOON_INTERVAL_DAYS = 25.5;
const RED_MOON_WARNING_DAYS = 4;

function redMoonState(today, dates) {
  const sorted = dates.slice().sort((a,b)=>a-b).filter((d,i,a)=>!i || d!==a[i-1]);
  const past = sorted.filter(d=>d<=today);
  const future = sorted.filter(d=>d>today);
  if (!sorted.length) return {target:null,days:null};
  const gaps = [];
  for (let i=past.length-1; i>0 && gaps.length<12; i--) {
    const gap = past[i]-past[i-1];
    if (gap>=20 && gap<=35) gaps.push(gap);
  }
  gaps.sort((a,b)=>a-b);
  const mid = Math.floor(gaps.length/2);
  const median = (gaps[mid]+gaps[Math.floor((gaps.length-1)/2)])/2;
  const interval = gaps.length<3 ? RED_MOON_INTERVAL_DAYS : Math.max(21,Math.min(35,median));
  const anchor = past.length ? past[past.length-1] : future[0];
  const cycle = Math.ceil((today-anchor)/interval);
  const target = future.length ? future[0] : anchor+Math.floor(cycle*interval);
  return {anchor,interval,target,futureCount:future.length,days:target-RED_MOON_WARNING_DAYS-today};
}

function showRedMoon(days) {
  const line = document.getElementById("red-moon");
  line.hidden = !Number.isFinite(days) || days > 0;
  line.textContent = line.hidden ? "" : "Red Moon";
}

function redMoon() {
  showRedMoon(null);
}

if (typeof window !== "undefined") {
  const update = () => {
    if (window.SkyAndroid && window.SkyAndroid.redMoon) window.SkyAndroid.redMoon();
    else redMoon();
  };
  update();
  setInterval(update,60000);
  window.addEventListener("pageshow",update);
  document.addEventListener("visibilitychange",()=>{if (!document.hidden) update();});
}
