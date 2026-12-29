// Runs the page's own calendar code against made-up calendars.
const test=require("node:test"), assert=require("node:assert"), fs=require("node:fs"), vm=require("node:vm"), path=require("node:path");
process.env.TZ="America/New_York";
const docs=path.join(__dirname,"..","docs");
function page(native) {
  const nodes={};
  const node=()=>({hidden:false,textContent:"",value:"",children:[],replaceChildren(){this.children=[];},append(...n){this.children.push(...n);},showModal(){},close(){},addEventListener(){}});
  const el=id=>nodes[id]??=node();
  const box=vm.createContext({console,native,el,text:(id,t)=>{el(id).textContent=t;},timed(){},document:{createElement:node},Intl,Date,JSON});
  vm.runInContext(fs.readFileSync(path.join(docs,"ical.js"),"utf8"),box);
  vm.runInContext(fs.readFileSync(path.join(docs,"calendar.js"),"utf8"),box);
  box.nodes=nodes;
  return box;
}
const ics=(...events)=>["BEGIN:VCALENDAR","VERSION:2.0",...events.flatMap(e=>["BEGIN:VEVENT",...e,"END:VEVENT"]),"END:VCALENDAR"].join("\r\n");
const at=(d,h=0)=>new Date(2026,0,d,h).getTime();
const week=(box,source,from=5,to=12)=>JSON.parse(JSON.stringify(box.readImport(source,at(from),at(to))));
const weekly=(uid,title,time="100000")=>[`UID:${uid}`,`SUMMARY:${title}`,`DTSTART:20260105T${time}`,`DTEND:20260105T110000`,"RRULE:FREQ=WEEKLY"];

test("a changed repeat affects only its own event",()=>{
  const got=week(page(),ics(weekly("a","Alpha"),weekly("b","Beta"),
    ["UID:a","SUMMARY:Alpha moved","RECURRENCE-ID:20260105T100000","DTSTART:20260106T100000","DTEND:20260106T110000"]));
  assert.deepEqual(got.map(e=>e.title).sort(),["Alpha moved","Beta"]);
});
test("a repeat moved here from a later week is shown",()=>{
  const got=week(page(),ics(weekly("a","Alpha"),
    ["UID:a","SUMMARY:Early","RECURRENCE-ID:20260119T100000","DTSTART:20260108T100000","DTEND:20260108T110000"]));
  assert.deepEqual(got.map(e=>e.title).sort(),["Alpha","Early"]);
});
test("a repeat moved past the week does not hide the ones after it",()=>{
  const got=week(page(),ics(["UID:a","SUMMARY:Daily","DTSTART:20260105T100000","DTEND:20260105T110000","RRULE:FREQ=DAILY;COUNT=5"],
    ["UID:a","SUMMARY:Daily","RECURRENCE-ID:20260106T100000","DTSTART:20260120T100000","DTEND:20260120T110000"]));
  assert.deepEqual(got.map(e=>new Date(e.start).getDate()).sort(),[5,7,8,9]);
});
test("cancelled and excluded repeats stay out, all-day events stay on their day",()=>{
  const got=week(page(),ics(["UID:a","SUMMARY:Daily","DTSTART:20260105T100000","DTEND:20260105T110000","RRULE:FREQ=DAILY;COUNT=4","EXDATE:20260106T100000"],
    ["UID:a","SUMMARY:Daily","STATUS:CANCELLED","RECURRENCE-ID:20260107T100000","DTSTART:20260107T100000"],
    ["UID:h","SUMMARY:Holiday","DTSTART;VALUE=DATE:20260109","DTEND;VALUE=DATE:20260110"]));
  assert.deepEqual(got.map(e=>new Date(e.start).getDate()).sort(),[5,8,9]);
  assert.deepEqual(got.find(e=>e.allDay),{title:"Holiday",start:at(9),end:at(10),allDay:true,calendar:"iCal"});
});
test("one broken event is reported and the rest still show",()=>{
  const box=page();
  const got=week(box,ics(["UID:x","SUMMARY:Broken","RRULE:FREQ=WEEKLY"],weekly("a","Alpha")));
  assert.deepEqual(got.map(e=>e.title),["Alpha"]);
  assert.equal(box.nodes["calendar-status"].textContent,"1 event could not be read.");
});

function phone() {
  const calls={feed:0,days:null,settings:0};
  return {calls,isAlias:t=>t==="Secret",alias:()=>1,week(){},feed(){calls.feed++;},feedSettings(){calls.settings++;},feedDays(d){calls.days=d;}};
}
const shown=box=>box.nodes["week-events"].children.flatMap(n=>n.children.length?[n.children[0]]:[]);
test("the subscription shows with the phone's events, each once and without private ones",()=>{
  const native=phone(), box=page(native);
  assert.equal(native.calls.feed,1);
  box.loadWeek(Date.UTC(2026,0,5)/86400000);
  box.receiveWeek(Date.UTC(2026,0,5)/86400000,[{title:"Alpha",start:at(5,10),end:at(5,11),allDay:false,calendar:"Phone"}]);
  const source=ics(weekly("a","Alpha"),weekly("b","Beta","103000"),weekly("s","Secret"));
  box.receiveFeed({saved:true,source,updated:at(5),problem:null});
  assert.deepEqual(shown(box),["Alpha","Beta"]);
  assert.match(box.nodes["feed-status"].textContent,/^Subscription updated Jan 5/);
  box.receiveFeed({saved:true,source,updated:at(5),problem:"Could not update the subscription."});
  assert.deepEqual(shown(box),["Alpha","Beta"]);
  assert.match(box.nodes["feed-status"].textContent,/^Could not update the subscription\. Subscription updated/);
  box.receiveFeed({saved:false,source:null,updated:0,problem:null});
  assert.deepEqual(shown(box),["Alpha"]);
  assert.equal(native.calls.days,"[]");
  assert.equal(box.nodes["feed-label"].textContent,"Subscribe");
});
test("only days with a private match are kept for Red Moon",()=>{
  const native=phone(), box=page(native), now=new Date();
  const day=n=>new Date(now.getFullYear(),now.getMonth(),now.getDate()+n);
  const stamp=d=>`${d.getFullYear()}${String(d.getMonth()+1).padStart(2,"0")}${String(d.getDate()).padStart(2,"0")}`;
  const allDay=(uid,title,n)=>[`UID:${uid}`,`SUMMARY:${title}`,`DTSTART;VALUE=DATE:${stamp(day(n))}`,`DTEND;VALUE=DATE:${stamp(day(n+1))}`];
  box.receiveFeed({saved:true,updated:1,problem:null,source:ics(allDay("1","Secret",-28),allDay("2","Secret",3),allDay("3","Work",5),allDay("4","Secret",-2000))});
  const number=n=>Date.UTC(day(n).getFullYear(),day(n).getMonth(),day(n).getDate())/86400000;
  assert.equal(native.calls.days,JSON.stringify([number(-28),number(3)]));
});
test("a large calendar stays quick",()=>{
  const many=Array.from({length:2000},(_,i)=>weekly("u"+i,"Event "+i)), box=page(), began=Date.now();
  assert.equal(week(box,ics(...many)).length,2000);
  assert.ok(Date.now()-began<5000,`${Date.now()-began} ms`);
});
test("the calendar list shows what Sky keeps on and passes on a tick",()=>{
  const asked=[], native={...phone(),calendars(){},allowCalendars(){asked.push("allow");},keepCalendar(id,on){asked.push([id,on]);}}, box=page(native);
  const list=[{id:2,name:"Team",account:"me",on:true},{id:4,name:"Old",account:"me",on:false}];
  box.receiveCalendars({allowed:false,repaired:0,list});
  assert.equal(box.nodes["allow-calendars"].hidden,false);
  box.nodes["allow-calendars"].onclick();
  box.receiveCalendars({allowed:true,repaired:1,list});
  const boxes=box.nodes["calendar-list"].children.map(row=>row.children[0]);
  assert.deepEqual(boxes.map(b=>[b.checked,b.disabled]),[[true,false],[false,false]]);
  boxes[1].checked=true; boxes[1].onchange();
  assert.deepEqual(asked,["allow",[4,true]]);
  assert.match(box.nodes["calendar-kept"].textContent,/^A calendar was switched off/);
  box.receiveCalendars({allowed:true,repaired:0,list:[]});
  assert.equal(box.nodes["phone-calendars"].hidden,true);
});
