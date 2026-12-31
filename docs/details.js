// Rows that open to show more, the month of moon phases, and short facts.
const facts={
  Mercury:["Mercury circles the Sun in 88 days, but one full day and night there lasts 176 Earth days.","Mercury swings from about 800°F by day to −290°F at night, because it has almost no air to hold heat."],
  Venus:["Venus spins backwards, so the Sun rises in the west there.","Venus is the hottest planet, at about 900°F, even though Mercury is closer to the Sun. Its thick air traps heat.","Venus takes 243 days to turn once, longer than its 225-day year."],
  Mars:["Olympus Mons on Mars is the tallest volcano known, about two and a half times the height of Everest above sea level.","A day on Mars lasts 24 hours and 37 minutes, so its clocks would feel almost normal."],
  Jupiter:["Jupiter is so large that its Great Red Spot, a single storm, is wider than Earth.","Jupiter spins once in under 10 hours, the shortest day of any planet.","Binoculars held steady can show Jupiter's four largest moons, which Galileo spotted in 1610."],
  Saturn:["Saturn is less dense than water.","Saturn's main rings stretch about 175,000 miles across, but in most places are only about 30 feet thick.","A small telescope is enough to see Saturn's rings."],
  Moon:["The Moon always shows us the same face, because it turns once for each trip around Earth.","The Moon drifts about an inch and a half farther from Earth every year.","The dark patches on the Moon are plains of ancient lava, once mistaken for seas.","Footprints left on the Moon can last millions of years, because there is no wind or rain to wear them away."],
  Sun:["Sunlight takes about 8 minutes and 20 seconds to reach you.","The Sun holds about 99.8% of all the mass in the solar system."],
  Rise:["The Moon rises about 50 minutes later each day, on average.","The Moon looks huge near the horizon, but it is an illusion. Cover it with your thumb and it is the same size as when it is high."],
  ISS:["The space station travels about 17,500 miles an hour and circles Earth every 90 minutes or so.","People have lived on the space station without a break since November 2000.","The station's crew see about 16 sunrises a day."],
  Starlink:["Starlink satellites are launched in groups. They look like a string of lights at first, then spread out as they climb.","You see satellites after sunset because they are high enough to still be in sunlight."]
};
const dayIndex=()=>Math.floor(Date.now()/86400000);
const factFor=name=>facts[name][dayIndex()%facts[name].length];
function eventFact(name) {
  if (/solstice/i.test(name)) return "At a solstice, the Sun's path is as far north or south as it gets. The word means \"sun stands still\".";
  if (/equinox/i.test(name)) return "At an equinox, day and night are nearly equal everywhere on Earth.";
  if (/perigee|closest/i.test(name)) return "The Moon's path is an oval. Near its closest point, it looks up to 14% wider than at its farthest.";
  if (/apogee|farthest/i.test(name)) return "At its farthest, the Moon is about 30,000 miles more distant than at its closest.";
  if (/full/i.test(name)) return "A full moon rises around sunset and stays up all night.";
  if (/new/i.test(name)) return "Around a new moon the night sky is darkest, so it is the best time to look for faint stars.";
  if (/half|quarter/i.test(name)) return "A half moon is the best time to look for craters. Shadows along the edge of the light make them stand out.";
  if (/near|close|–|and/i.test(name)) return "They only look close together. The planet is at least a hundred times farther away than the Moon.";
  return factFor("Moon");
}
/** Makes a row open and close a panel, which is built the first time it opens. */
function expandable(row, build) {
  let panel;
  const toggle=()=>{
    const open=row.getAttribute("aria-expanded")!=="true";
    if (open && !panel) {
      panel=part("div","","panel");
      build(panel);
      (row.nextElementSibling?.classList.contains("watch") ? row.nextElementSibling : row).after(panel);
    }
    row.setAttribute("aria-expanded",String(open));
    panel.hidden=!open;
  };
  row.classList.add("opens");
  row.setAttribute("role","button");
  row.setAttribute("aria-expanded","false");
  row.tabIndex=0;
  row.onclick=toggle;
  row.onkeydown=e=>{if (e.key==="Enter" || e.key===" ") {e.preventDefault();toggle();}};
}
function factLine(words) {
  const line=part("p","","fact");
  line.append(icon("star"),part("span",words));
  return line;
}
function grid(pairs) {
  const box=part("dl","","grid");
  for (const [name,value] of pairs) if (value!==undefined && value!==null && value!=="") {
    const cell=part("div","");
    const dd=part("dd",""); if (value instanceof Node) dd.append(value); else dd.textContent=value;
    cell.append(part("dt",name),dd);
    box.append(cell);
  }
  return box;
}
const span=ms=>Math.floor(ms/3600000)+"h "+Math.round(ms%3600000/60000)+"m";

function hourCard(h, i, label) {
  const t=h.time[i], item=part("div","","hour"), wet=h.precipitation_probability[i], chance=part("span",wet>=10 ? wet+"%" : "","wet");
  if (wet>=10) chance.prepend(icon("drop"));
  timed(item,t*1000,(t+3600)*1000);
  item.title=weatherCode(h.weather_code[i])+(wet==null ? "" : ", "+wet+"% chance of rain or snow");
  item.setAttribute("role","img");
  item.setAttribute("aria-label",time(t*1000,true)+", "+Math.round(h.temperature_2m[i])+"°, "+item.title);
  item.append(part("span",label || time(t*1000).replace(":00",""),"at"),icon(weatherIcon(h.weather_code[i],isDay(h.is_day?.[i],t))),part("strong",Math.round(h.temperature_2m[i])+"°"),chance);
  return item;
}
function dayDetails(panel, weather, i) {
  const d=weather.daily, h=weather.hourly, from=d.time[i], to=d.time[i+1] || from+86400;
  const strip=part("div","","hours");
  h.time.forEach((t,n)=>{if (t>=from && t<to) strip.append(hourCard(h,n));});
  const uv=d.uv_index_max?.[i], level=uv<3?"low":uv<6?"moderate":uv<8?"high":uv<11?"very high":"extreme", rain=d.precipitation_sum?.[i];
  panel.append(strip,grid([
    ["Sunrise",d.sunrise && time(d.sunrise[i]*1000)],["Sunset",d.sunset && time(d.sunset[i]*1000)],
    ["Daylight",d.sunrise && span((d.sunset[i]-d.sunrise[i])*1000)],["Rain or snow, as water",rain===undefined ? null : rain.toFixed(2)+" in"],
    ["Strongest wind",d.wind_speed_10m_max && Math.round(d.wind_speed_10m_max[i])+" mph"],["Gusts",d.wind_gusts_10m_max && Math.round(d.wind_gusts_10m_max[i])+" mph"],
    ["Feels like",d.apparent_temperature_max && Math.round(d.apparent_temperature_min[i])+"° to "+Math.round(d.apparent_temperature_max[i])+"°"],
    ["UV index",uv===undefined || uv===null ? null : Math.round(uv)+", "+level]]));
}

const miles=au=>{const m=au*92955807; return m>=1e6 ? (m/1e6).toFixed(m<1e7?1:0)+" million miles" : Math.round(m).toLocaleString("en-US")+" miles";};
const compass=degrees=>["north","northeast","east","southeast","south","southwest","west","northwest"][Math.round(degrees/45)%8];
function where(body, p, at) {
  const A=Astronomy, observer=new A.Observer(p.lat,p.lon,0), date=new Date(at);
  const ofDate=A.Equator(body,date,observer,true,true), sky=A.Horizon(date,observer,ofDate.ra,ofDate.dec,"normal");
  const j2000=A.Equator(body,date,observer,false,true);
  return {height:sky.altitude,azimuth:sky.azimuth,direction:compass(sky.azimuth),distance:ofDate.dist,stars:A.Constellation(j2000.ra,j2000.dec).name};
}
const position=w=>w.height>0 ? Math.round(w.height)+"° up in the "+w.direction : "Below the horizon";
const withArrow=(words,w)=>{const box=part("span",words); if (w.height>0) box.append(compassArrow(w.azimuth,w.direction)); return box;};
function planetDetails(panel, body, p, from, until) {
  const A=Astronomy, now=where(body,p,Date.now()), top=A.SearchHourAngle(body,new A.Observer(p.lat,p.lon,0),0,new Date(from));
  const mag=A.Illumination(body,new Date()).mag, peak=+top.time.date;
  panel.append(grid([["Right now",withArrow(position(now),now)],["Highest",peak<=until ? time(peak)+", "+Math.round(top.hor.altitude)+"° up" : null],["Constellation",now.stars],
    ["Distance",miles(now.distance)],["Its light takes",now.distance*499.005<3600 ? Math.round(now.distance*499.005/60)+" minutes to reach you" : (now.distance*499.005/3600).toFixed(1)+" hours to reach you"],
    ["Brightness",mag<-3?"Brighter than any star":mag<0?"As bright as the brightest stars":mag<1.5?"Easy to spot":"Look in a dark sky"]]),factLine(factFor(body)));
}
function moonDetails(panel, p) {
  const A=Astronomy, w=where("Moon",p,Date.now()), day=ms=>new Date(ms).toLocaleDateString("en-US",{timeZone:zone,weekday:"short",month:"short",day:"numeric"});
  const next=angle=>day(+A.SearchMoonPhase(angle,new Date(),40).date);
  panel.append(grid([["Right now",withArrow(position(w),w)],["Distance",miles(w.distance)],["Constellation",w.stars],["Next new moon",next(0)],["Next full moon",next(180)]]),factLine(factFor("Moon")));
}
/** The eight main shapes of this month in order, with tonight marked, so the direction of change is clear. */
function moonMonth(angle) {
  const A=Astronomy, now=Date.now(), names=["New","Growing crescent","First half","Growing","Full","Shrinking","Last half","Shrinking crescent"];
  let at=+A.SearchMoonPhase(0,new Date(now-31*86400000),31).date;
  const following=+A.SearchMoonPhase(0,new Date(at+86400000),31).date;
  if (following<=now) at=following;
  const nearest=Math.round(angle/45)%8, last=angle>337.5;
  const strip=part("div","","phases"), day=ms=>new Date(ms).toLocaleDateString("en-US",{timeZone:zone,month:"short",day:"numeric"});
  names.forEach((name,i)=>{
    if (i) at=+A.SearchMoonPhase(i*45,new Date(at),30).date;
    const cell=part("div","","phase"), disc=part("canvas","");
    disc.width=disc.height=72;
    drawMoon(i*45,disc);
    const tonight=i===nearest && !(last && i===0) || last && i===7;
    if (tonight) cell.classList.add("tonight");
    else if (at<now) cell.classList.add("gone");
    cell.title=name+", "+day(at);
    cell.setAttribute("role","img");
    cell.setAttribute("aria-label",(tonight ? "Tonight, nearest to " : "")+cell.title);
    cell.append(disc,part("small",tonight ? "Now" : day(at)));
    strip.append(cell);
  });
  const track=part("div","","bar month"), dot=part("i","");
  dot.style.left=angle/360*100+"%";
  track.append(dot);
  el("phases").replaceChildren(strip,track,part("small",angle<180 ? "Growing toward full: the light spreads from right to left." : "Shrinking toward new: the dark spreads from right to left."));
}
function skyDetails(s, p) {
  moonMonth(s.angle);
  const lunar=document.querySelector(".lunar");
  lunar.nextElementSibling?.classList.contains("panel") && lunar.nextElementSibling.remove();
  expandable(lunar,panel=>moonDetails(panel,p));
  const near=[["Sun"],["Sun"],["Moon","Rise"],["Moon","Rise"]];
  Array.from(el("times").querySelectorAll(":scope > .row")).forEach((row,i)=>expandable(row,panel=>{
    const [body,fact]=near[i], w=where(body,p,[s.sunrise,s.sunset,s.moonrise,s.moonset][i]);
    const nowW=where(body,p,Date.now());
    panel.append(grid([["Look toward the",withArrow(w.direction,{...w,height:1})],["The "+body+" now",withArrow(position(nowW),nowW)]]),factLine(factFor(fact || body)));
  }));
  Array.from(el("planets").querySelectorAll(":scope > .row")).forEach((row,i)=>expandable(row,panel=>planetDetails(panel,s.planets[i].body,p,s.planets[i].from,s.planets[i].until)));
  Array.from(el("events").querySelectorAll(":scope > .row")).forEach((row,i)=>expandable(row,panel=>panel.append(factLine(eventFact(s.events[i].name)))));
}
