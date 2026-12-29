const agenda = el("agenda");
let weekDay, phoneEvents = [], feedSource = null;
const imports = new Map();
const dayNumber = date => Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000;
function midnight(day) {
  const utc = new Date(day*86400000);
  return new Date(utc.getUTCFullYear(),utc.getUTCMonth(),utc.getUTCDate()).getTime();
}
/** Every occurrence that touches the range, with changed repeats matched to their own event. */
function occurrences(source, first, last) {
  const root = new ICAL.Component(ICAL.parse(source));
  for (const component of root.getAllSubcomponents("vtimezone")) {
    const tz = new ICAL.Timezone(component);
    ICAL.TimezoneService.register(tz);
  }
  const calendar=root.getFirstPropertyValue("x-wr-calname") || "iCal";
  const result = [], masters=[], changed=new Map();
  let unread=0;
  const add=(item,from,to)=>{
    const start=from.toJSDate().getTime(), end=to.toJSDate().getTime();
    if (start>=last || end<first || item.component.getFirstPropertyValue("status")==="CANCELLED") return;
    result.push({title:item.summary || "Untitled",start,end,allDay:from.isDate,calendar});
  };
  const attempt=action=>{ try { action(); } catch { unread++; } };
  for (const component of root.getAllSubcomponents("vevent")) attempt(()=>{
    if (!component.hasProperty("recurrence-id")) { masters.push(component); return; }
    const uid=component.getFirstPropertyValue("uid");
    if (!changed.has(uid)) changed.set(uid,[]);
    changed.get(uid).push(component);
  });
  for (const component of masters) attempt(()=>{
    const own=changed.get(component.getFirstPropertyValue("uid")) || [];
    const event = new ICAL.Event(component,{exceptions:own});
    if (component.getFirstPropertyValue("status")==="CANCELLED") return;
    const replaced=new Set(own.map(c=>c.getFirstPropertyValue("recurrence-id").toJSDate().getTime()));
    const it = event.iterator();
    let occurrence, remaining=100000;
    while (remaining-- && (occurrence=it.next())) {
      const time=occurrence.toJSDate().getTime();
      if (time>=last) break;
      if (replaced.has(time)) continue;
      const detail=event.getOccurrenceDetails(occurrence);
      add(detail.item,detail.startDate,detail.endDate);
    }
  });
  // A changed repeat may have moved into this range from any other week.
  for (const component of [...changed.values()].flat()) attempt(()=>{
    const event=new ICAL.Event(component,{exceptions:[]});
    add(event,event.startDate,event.endDate);
  });
  return {result,unread};
}
function readImport(source, first, last) {
  const {result,unread}=occurrences(source,first,last);
  if (unread) text("calendar-status",unread+(unread===1?" event":" events")+" could not be read.");
  return result.filter(e=>!native?.isAlias(e.title));
}
function showWeek() {
  const start = midnight(weekDay), end = midnight(weekDay+7);
  const events = phoneEvents.slice();
  for (const source of [...imports.values(),feedSource]) {
    if (!source) continue;
    try { events.push(...readImport(source,start,end)); }
    catch { text("calendar-status","Could not read an imported calendar."); }
  }
  const seen=new Set();
  const items=events.sort((a,b)=>a.start-b.start).filter(e=>{
    const key=JSON.stringify([e.title,e.start,e.end]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const today=dayNumber(new Date());
  if (weekDay===today && typeof showAgenda==="function") {
    todayItems=items.filter(e=>e.start<midnight(today+1) && (e.end>midnight(today) || e.start>=midnight(today)));
    showAgenda();
  }
  const view=el("week-events");
  view.replaceChildren();
  const fmt = new Intl.DateTimeFormat("en-US",{hour:"numeric",minute:"2-digit"});
  for (let i=0;i<7;i++) {
    const from=midnight(weekDay+i), to=midnight(weekDay+i+1);
    const day=document.createElement("h3");
    day.textContent=new Date(from).toLocaleDateString("en-US",{weekday:"long",month:"short",day:"numeric"});
    timed(day,from,to);
    if (weekDay+i===today) day.className="today";
    view.append(day);
    const daily=items.filter(e=>e.start<to && (e.end>from || e.start>=from));
    if (!daily.length) {
      const empty=document.createElement("small");
      empty.textContent="No events";
      view.append(empty);
    }
    for (const e of daily) {
      const card=document.createElement("article"), details=document.createElement("small");
      const times=e.allDay?"All day":(e.start<from?"Continues":fmt.format(e.start))+
        (e.end>e.start && e.end<=to?" – "+fmt.format(e.end):"");
      details.textContent=[times,e.calendar].filter(Boolean).join(" · ");
      card.append(e.title,details);
      timed(card,e.start,e.end>e.start ? e.end : undefined);
      view.append(card);
    }
  }
  el("clear-calendar").hidden=imports.size===0;
}
function receiveWeek(day, events) {
  if (day!==weekDay) return;
  phoneEvents=events || [];
  text("calendar-status",events || feedSource ? "" : "Calendar access unavailable. You can add an iCal file.");
  showWeek();
}
function loadWeek(day) {
  weekDay=day;
  phoneEvents=[];
  const format = new Intl.DateTimeFormat("en-US",{month:"short",day:"numeric"});
  text("week-title",format.format(midnight(day))+" – "+format.format(midnight(day+6)));
  text("calendar-status",native ? "Loading calendars…" : imports.size?"":"Add an iCal file to view its events.");
  showWeek();
  if (native) native.week(day);
}
el("calendar-open").onclick=()=>{agenda.showModal();loadWeek(dayNumber(new Date()));};
el("today-week").onclick=()=>loadWeek(dayNumber(new Date()));
el("prev-week").onclick=()=>loadWeek(weekDay-7);
el("next-week").onclick=()=>loadWeek(weekDay+7);
el("close-agenda").onclick=()=>agenda.close();
el("import-calendar").onclick=()=>el("calendar-file").click();
el("calendar-file").onchange=async e=>{
  for (const file of e.target.files) {
    try {
      const source=await file.text();
      if (new ICAL.Component(ICAL.parse(source)).name!=="vcalendar") throw Error();
      imports.set(file.name,source);
      text("calendar-status","");
    } catch {text("calendar-status","Could not read that iCal file.");}
  }
  e.target.value="";
  showWeek();
};
el("clear-calendar").onclick=()=>{imports.clear();showWeek();};
if (native?.alias) {
  el("alias-settings").hidden=false;
  for (const add of [true,false]) {
    el(add?"alias-add":"alias-remove").onclick=()=>{
      const field=el("alias-input");
      if (!field.value.trim()) return;
      const count=native.alias(field.value,add);
      field.value="";
      text("alias-count",count+" saved");
      feedDays();
      loadWeek(weekDay);
    };
  }
}
/** Red Moon entries in the subscription count the same as those from the phone's calendars. */
function feedDays() {
  if (!native?.feedDays) return;
  const today=new Date(), y=today.getFullYear(), m=today.getMonth(), d=today.getDate();
  const first=new Date(y-3,m,d).getTime(), last=new Date(y,m+6,d+2).getTime();
  const known=new Map(), days=new Set();
  const matches=title=>{
    if (!known.has(title)) known.set(title,native.isAlias(title));
    return known.get(title);
  };
  try {
    for (const e of feedSource ? occurrences(feedSource,first,last).result : [])
      if (e.start>=first && matches(e.title)) days.add(dayNumber(new Date(e.start)));
  } catch { return; }
  native.feedDays(JSON.stringify([...days].sort((a,b)=>a-b)));
}
function feedChecking() { text("feed-status","Checking the link…"); }
function receiveFeed(feed) {
  feedSource=feed.source;
  text("feed-label",feed.saved?"Subscription":"Subscribe");
  const when=feed.updated ? new Date(feed.updated).toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}) : "";
  text("feed-status",[feed.problem,feed.source && when && "Subscription updated "+when+"."].filter(Boolean).join(" "));
  feedDays();
  if (weekDay!==undefined) showWeek();
}
if (native?.feed) {
  el("feed-open").hidden=false;
  el("feed-open").onclick=()=>native.feedSettings();
  el("calendar-open").addEventListener("click",()=>native.feed());
  native.feed();
}
function receiveCalendars(state) {
  el("phone-calendars").hidden=!state.list.length;
  if (state.list.length && weekDay===undefined) loadWeek(dayNumber(new Date())); // For the Today page.
  el("allow-calendars").hidden=state.allowed;
  const list=el("calendar-list");
  list.replaceChildren();
  for (const c of state.list) {
    const row=document.createElement("label"), box=document.createElement("input"), account=document.createElement("small");
    box.type="checkbox";
    box.checked=c.on;
    box.disabled=!state.allowed;
    box.onchange=()=>native.keepCalendar(c.id,box.checked);
    account.textContent=c.account;
    row.append(box,c.name,account);
    list.append(row);
  }
  if (state.repaired) text("calendar-kept",(state.repaired===1?"A calendar was":state.repaired+" calendars were")+" switched off on this phone. Sky turned "+(state.repaired===1?"it":"them")+" back on. Events should appear shortly.");
}
if (native?.calendars) {
  el("allow-calendars").onclick=()=>native.allowCalendars();
  el("calendar-open").addEventListener("click",()=>native.calendars());
  native.calendars();
}
