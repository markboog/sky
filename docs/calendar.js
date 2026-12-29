const agenda = el("agenda");
let weekDay, phoneEvents = [];
const imports = new Map();
const dayNumber = date => Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000;
function midnight(day) {
  const utc = new Date(day*86400000);
  return new Date(utc.getUTCFullYear(),utc.getUTCMonth(),utc.getUTCDate()).getTime();
}
function readImport(source, first, last) {
  const root = new ICAL.Component(ICAL.parse(source));
  for (const component of root.getAllSubcomponents("vtimezone")) {
    const tz = new ICAL.Timezone(component);
    ICAL.TimezoneService.register(tz);
  }
  const items = root.getAllSubcomponents("vevent");
  const result = [];
  for (const component of items) {
    if (component.hasProperty("recurrence-id")) continue;
    const event = new ICAL.Event(component);
    if (component.getFirstPropertyValue("status")==="CANCELLED") continue;
    if (native?.isAlias(event.summary || "")) continue;
    const it = event.iterator();
    let occurrence, remaining=100000;
    while (remaining-- && (occurrence=it.next())) {
      const detail=event.getOccurrenceDetails(occurrence);
      const start=detail.startDate.toJSDate().getTime();
      const end=detail.endDate.toJSDate().getTime();
      if (start>=last) break;
      if (end<first || detail.item.component.getFirstPropertyValue("status")==="CANCELLED") continue;
      const title=detail.item.summary || "Untitled";
      if (native?.isAlias(title)) continue;
      result.push({title,start,end,allDay:detail.startDate.isDate,calendar:root.getFirstPropertyValue("x-wr-calname") || "iCal"});
    }
  }
  return result;
}
function showWeek() {
  const start = midnight(weekDay), end = midnight(weekDay+7);
  const events = phoneEvents.slice();
  for (const source of imports.values()) {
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
  const view=el("week-events");
  view.replaceChildren();
  const fmt = new Intl.DateTimeFormat("en-US",{hour:"numeric",minute:"2-digit"});
  for (let i=0;i<7;i++) {
    const from=midnight(weekDay+i), to=midnight(weekDay+i+1);
    const day=document.createElement("h3");
    day.textContent=new Date(from).toLocaleDateString("en-US",{weekday:"long",month:"short",day:"numeric"});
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
      view.append(card);
    }
  }
  el("clear-calendar").hidden=imports.size===0;
}
function receiveWeek(day, events) {
  if (day!==weekDay) return;
  phoneEvents=events || [];
  text("calendar-status",events ? "" : "Calendar access unavailable. You can add an iCal file.");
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
      loadWeek(weekDay);
    };
  }
}
