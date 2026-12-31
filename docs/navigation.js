function showTab(name) {
  for (const section of document.querySelectorAll("main > [data-tab]")) section.hidden=section.dataset.tab!==name;
  for (const button of document.querySelectorAll("#tabs [data-show]")) {
    if (button.dataset.show===name) button.setAttribute("aria-current","page");
    else button.removeAttribute("aria-current");
  }
  // Shared header: location picker + actions stay visible on every tab.
  if (!["today","weather","sky"].includes(name)) el("manage").hidden=true;
  text("page-title",{today:"Today",weather:"Weather",sky:"Sky",markets:"Markets",reading:"Reading"}[name] || "");
  try { localStorage.setItem("tab",name); } catch {}
  showAgenda();
  if (name==="today") loadHistory();
  if (name==="sky") { renderAlerts(); if (native?.alerts) native.alerts(); if (lastRender?.p) loadHappenings(lastRender.p); ensureSolar(); }
  else if (typeof stopSolarPlay==="function") stopSolarPlay();
  if (typeof updateFoldBar==="function") updateFoldBar();
  if (name==="markets") loadMarkets();
  if (name==="reading") loadReading();
  window.scrollTo(0,0);
}
for (const button of document.querySelectorAll("#tabs [data-show]")) button.onclick=()=>showTab(button.dataset.show);

let selectedWatch;
function watchRow(row,name,when) {
  if (!when || when<=Date.now()) return;
  const controls=document.createElement("div");
  controls.className="watch";
  const timer=document.createElement("span");
  timer.dataset.when=when;
  const button=document.createElement("button");
  button.append(icon("bell"),"Remind me");
  button.onclick=()=>{
    selectedWatch={name,when};
    text("reminder-title",name);
    text("reminder-time",time(when,true));
    text("reminder-status","");
    el("reminder").showModal();
  };
  controls.append(timer,button);
  row.after(controls);
  updateTimers();
}
function updateTimers() {
  document.querySelectorAll(".watch span").forEach(timer=>{
    const seconds=Math.ceil((Number(timer.dataset.when)-Date.now())/1000);
    const hours=Math.floor(seconds/3600),minutes=Math.floor(seconds%3600/60);
    timer.textContent=seconds<=0?"Now":hours?hours+"h "+minutes+"m":minutes+"m "+seconds%60+"s";
  });
}
setInterval(updateTimers,1000);
function watchSky(s,p) {
  const times=Array.from(el("times").children);
  [s.sunrise,s.sunset,s.moonrise,s.moonset].forEach((when,i)=>watchRow(times[i],times[i].firstChild.textContent,when));
  const planets=Array.from(el("planets").children);
  s.planets.forEach((v,i)=>watchRow(planets[i],v.body+" · "+v.direction,v.from));
  const events=Array.from(el("events").children);
  s.events.forEach((v,i)=>watchRow(events[i],v.name,v.time));
  loadPasses(p);
}
el("cancel-reminder").onclick=()=>el("reminder").close();
el("save-reminder").onclick=()=>{
  const {name,when}=selectedWatch;
  const where=places[selected].name;
  const delay=Number(el("lead").value);
  const at=when-delay*60000;
  if (at<=Date.now()) return text("reminder-status","Choose a shorter lead time.");
  if (native?.remind) {
    native.remind(name+" · "+where,at);
    return;
  }
  const stamp=d=>new Date(d).toISOString().replace(/[-:]/g,"").split(".")[0]+"Z";
  const summary=(name+" · "+where).replace(/[\r\n]/g," ").replace(/([,;\\])/g,"\\$1");
  const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Sky//Reminder//EN","BEGIN:VEVENT",
    "UID:"+crypto.randomUUID()+"@sky","DTSTAMP:"+stamp(Date.now()),"DTSTART:"+stamp(when),
    "DTEND:"+stamp(when+600000),"SUMMARY:"+summary,"BEGIN:VALARM","ACTION:DISPLAY",
    "TRIGGER:-PT"+delay+"M","DESCRIPTION:"+summary,"END:VALARM","END:VEVENT","END:VCALENDAR"];
  const link=document.createElement("a");
  link.href=URL.createObjectURL(new Blob([lines.join("\r\n")+"\r\n"],{type:"text/calendar"}));
  link.download="sky-reminder.ics";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  text("reminder-status","Open the downloaded file in your calendar to save this reminder.");
};
function reminderStatus(ok) {
  text("reminder-status",ok?"Reminder set. Android may delay delivery.":"Allow notifications to use reminders.");
}
readingStart();
initFoldBar();
applyCollapsible();
start();
showTab(["today","weather","sky","markets","reading"].find(name=>name===localStorage.getItem("tab")) || "today");
document.addEventListener("visibilitychange",()=>{if (!document.hidden) { showGlance(); loadHistory(); if (!el("market-page").hidden) loadMarkets(); }});
