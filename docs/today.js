// The Today page: the day at a glance, and something that happened on this date.
let todayItems=null, history=null, story=0;
function openLink(url) {
  if (!/^https:\/\//.test(url)) return;
  if (native?.open) native.open(url);
  else window.open(url,"_blank","noopener");
}
function glance(name, title, detail) {
  const row=part("div","","glance"), words=part("div","");
  words.append(part("b",title),part("small",detail));
  row.append(icon(name),words);
  return row;
}
function showGlance() {
  if (!lastRender) return;
  const {p,s,weather}=lastRender, c=weather?.current, h=weather?.hourly, d=weather?.daily, box=el("glance"), rows=[];
  const hour=Number(new Date().toLocaleTimeString("en-US",{timeZone:zone,hour:"numeric",hourCycle:"h23"}));
  text("greeting",hour<5 ? "Good night" : hour<12 ? "Good morning" : hour<18 ? "Good afternoon" : "Good evening");
  text("greeting-date",new Date().toLocaleDateString("en-US",{timeZone:zone,weekday:"long",month:"long",day:"numeric"}));
  if (c) rows.push(glance(weatherIcon(c.weather_code,isDay(c.is_day,c.time)),Math.round(c.temperature_2m)+"° and "+weatherCode(c.weather_code).toLowerCase(),
    d?.time?.length ? "High "+Math.round(d.temperature_2m_max[0])+"°, low "+Math.round(d.temperature_2m_min[0])+"° in "+p.name.split(",")[0] : ""));
  if (h) {
    const now=Date.now()/1000, soon=h.time.map((t,i)=>i).filter(i=>h.time[i]+3600>now && h.time[i]<now+86400), wet=soon.find(i=>h.precipitation_probability[i]>=50);
    if (wet!==undefined) rows.push(glance("drop",(h.weather_code[wet]>=71 && h.weather_code[wet]<=77 || h.weather_code[wet]===85 || h.weather_code[wet]===86 ? "Snow" : "Rain or snow")+" likely "+(h.time[wet]<=now ? "now" : "around "+time(h.time[wet]*1000)),h.precipitation_probability[wet]+"% chance"));
    else rows.push(glance("clouds","Probably dry for 24 hours","No hour is above a 50% chance of rain or snow"));
  }
  if (d?.sunrise?.length>1) {
    const length=i=>d.sunset[i]-d.sunrise[i], change=Math.round(length(1)-length(0)), much=Math.abs(change)>=60 ? Math.floor(Math.abs(change)/60)+"m "+Math.abs(change)%60+"s" : Math.abs(change)+"s";
    rows.push(glance("sunrise",span(length(0)*1000)+" of daylight",change ? "Tomorrow is "+much+(change>0?" longer":" shorter") : "Tomorrow is the same length"));
  }
  rows.push(glance("crescent",s.phase,s.light+"% lit"+(s.planets.length ? ". Tonight: "+s.planets.map(v=>v.body).join(", ") : "")));
  box.replaceChildren(...rows);
  const names=[...s.planets.map(v=>v.body),"Moon","Sun","ISS"];
  el("cool-fact").replaceChildren(factLine(factFor(names[dayIndex()%names.length])));
}
function showAgenda() {
  const box=el("today-events");
  // Only on the Today page: other pages must not show what is on the calendar.
  el("today-calendar").hidden=!todayItems || document.querySelector("#tabs [aria-current]")?.dataset.show!=="today";
  if (typeof updateFoldBar==="function") updateFoldBar();
  if (!todayItems) return;
  box.replaceChildren(...todayItems.map(e=>{
    const row=part("div","","row");
    row.append(part("span",e.title),timed(part("span",e.allDay ? "All day" : time(e.start)),e.start,e.end>e.start ? e.end : undefined));
    return row;
  }));
  if (!todayItems.length) box.append(part("small","Nothing on your calendar today."));
}
const grim=/kill|murder|massacre|bomb|attack|crash|shoot|shot|dead|death|died|dies|execut|assassinat|terror|genocide|suicide|earthquake|tsunami|war\b|battle|invad|invasion|sink|sank|disaster|collapse|hijack|corpse|bod(y|ies)\b|imprison|convict/i;
const curious=/discover|invent|first|launch|publish|patent|theor|science|scientist|space|orbit|premiere|open|found|record|expedition|telescope|computer|museum|broadcast|element|flight/i;
const appeal=e=>(e.page.thumbnail ? 2 : 0)+(curious.test(e.words) ? 2 : 0)-(grim.test(e.words) ? 6 : 0)+Math.min(1,e.page.extract.length/800);
/** The best story first: something to be curious about, with a picture and enough to read. Grim events come last. */
function pickStories(events) {
  return events.map(e=>({year:e.year,words:e.text,page:e.pages.find(p=>p.thumbnail && p.extract?.length>120) || e.pages.find(p=>p.extract)}))
    .filter(e=>e.page?.content_urls).sort((a,b)=>appeal(b)-appeal(a));
}
function showStory() {
  const e=history[story%history.length], box=el("story"), years=new Date().getFullYear()-e.year, page=e.page;
  const picture=part("img","");
  picture.alt="";
  picture.hidden=true;
  if (page.thumbnail) {
    picture.onload=()=>{picture.hidden=false;};
    if (native?.picture) native.picture(page.thumbnail.source,"story-"+e.year);
    else picture.src=page.thumbnail.source;
    picture.id="picture-story-"+e.year;
  }
  const actions=part("div","","actions"), more=part("button","Learn more","main"), next=part("button","Another story");
  more.onclick=()=>openLink(page.content_urls.mobile?.page || page.content_urls.desktop.page);
  next.onclick=()=>{story++;showStory();};
  next.prepend(icon("next"));
  actions.append(more,next);
  box.replaceChildren(picture,part("div",e.year<0 ? -e.year+" BC" : e.year+(years>0 ? " · "+years+" years ago" : ""),"year"),part("p",e.words,"lead"),part("h3",page.normalizedtitle || page.title),part("p",page.extract),actions,part("small","From Wikipedia"));
}
/** Pictures reach the app as data, because its page has no internet access of its own. */
function receivePicture(id, data) {
  const picture=el("picture-"+id);
  if (picture && data) picture.src=data;
}
async function loadHistory() {
  const now=new Date(), key=String(now.getMonth()+1).padStart(2,"0")+"/"+String(now.getDate()).padStart(2,"0");
  let saved=null;
  try { saved=JSON.parse(localStorage.getItem("history") || "null"); } catch {}
  if (saved?.key!==key) {
    if (!history) text("story","Finding today's story…");
    try {
      const data=await request("https://api.wikimedia.org/feed/v1/wikipedia/en/onthisday/selected/"+key);
      saved={key,events:pickStories(data.selected).slice(0,12).map(e=>({year:e.year,words:e.words,page:{title:e.page.title,normalizedtitle:e.page.normalizedtitle,extract:e.page.extract,thumbnail:e.page.thumbnail,content_urls:e.page.content_urls}}))};
      if (!saved.events.length) throw Error("Nothing today");
      localStorage.setItem("history",JSON.stringify(saved));
      story=0;
    } catch { if (!history) text("story","Today's story needs an internet connection."); return; }
  }
  history=saved.events;
  showStory();
}
