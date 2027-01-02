const test=require("node:test"), assert=require("node:assert/strict"), vm=require("node:vm"), fs=require("node:fs"), path=require("node:path");
const source=name=>fs.readFileSync(path.join(__dirname,"../docs",name),"utf8");
/** Runs part of a page script, from one marker to another. */
function piece(name, from, to, wanted) {
  const code=source(name), start=code.indexOf(from), end=code.indexOf(to,start);
  assert.ok(start>=0 && end>start,"The script changed: "+from);
  const box=vm.createContext({});
  vm.runInContext(code.slice(start,end)+";this.found="+wanted,box);
  return box.found;
}
test("Red Moon only shows its name during the warning window and clears stale content",()=>{
  const line={textContent:"",hidden:true};
  const box=vm.createContext({document:{getElementById:()=>line}});
  vm.runInContext(source("red-moon.js"),box);
  for(const days of [0,-4]){
    box.showRedMoon(days,true);
    assert.equal(line.hidden,false);
    assert.equal(line.textContent,"Red Moon");
  }
  for(const days of [1,null]){
    box.showRedMoon(days);
    assert.equal(line.hidden,true);
    assert.equal(line.textContent,"");
  }
  assert.equal(box.redMoonState(100,[]).days,null);
  assert.equal(box.redMoonState(100,[104]).days,0);
});
test("a quote compares the last price with the previous close and skips gaps",()=>{
  const read=piece("markets.js","function readQuote","function spark","readQuote");
  const q=read({close:[100,null,110,null],previousClose:100,start:10,end:20,timestamp:[10,12,14,16]});
  assert.equal(q.last,110);
  assert.equal(Math.round(q.change*100)/100,10);
  assert.equal(q.start,10000);
  assert.equal(read({close:[null],previousClose:100,timestamp:[1]}),null);
  assert.equal(read({close:[5],timestamp:[1]}),null);
});
test("the story of the day prefers discoveries, and grim events come last",()=>{
  const pick=piece("today.js","const grim","function showStory","pickStories");
  const event=(text,thumbnail)=>({year:1900,text,pages:[{extract:"x".repeat(300),thumbnail,content_urls:{}}]});
  const order=pick([event("A bomb kills 40 people",{}),event("A king is crowned",{}),event("A new element is discovered",{}),{year:1,text:"No page",pages:[]}]);
  assert.deepEqual(Array.from(order,e=>e.words),["A new element is discovered","A king is crowned","A bomb kills 40 people"]);
});
test("a leaning is only ever sourced or quoted",()=>{
  const lean=piece("reading.js","const leaningWords","const small","leaning");
  assert.equal(lean({about:"Essays on birds",bio:"Writer"}),"Not stated");
  assert.equal(lean({about:"An independent newsletter"}),"Not stated");
  assert.match(lean({about:"A progressive look at cities"}),/own words include “progressive”/);
  assert.equal(lean({leaning:"Says so (source)",about:"conservative"}),"Says so (source)");
});
test("the slider uses stated leanings, and the mix takes one from each side",()=>{
  const code=source("reading.js"), box=vm.createContext({});
  vm.runInContext(code.slice(code.indexOf("const leaningWords"),code.indexOf("const small"))+";this.sideOf=sideOf;this.mixed=mixed",box);
  assert.equal(box.sideOf({about:"Essays on birds"}),"");
  assert.equal(box.sideOf({about:"A conservative magazine"}),"right");
  assert.equal(box.sideOf({about:"Where liberal and conservative writers argue"}),"");
  assert.equal(box.sideOf({leaning:"Libertarian (source)"}),"");
  const from=(side,at)=>({at,w:{side}});
  const out=box.mixed([from("left",9),from("left",8),from("left",7),from("center",6),from("center",5),from("right",4),from("right",3),from("",10)]);
  assert.deepEqual(Array.from(out,a=>a.w.side),["left","center","right","left","center","right"]);
});
test("every page file is saved for use offline",()=>{
  const listed=source("sw.js");
  for (const [,file] of source("index.html").matchAll(/<script defer src="([^"]+)"/g)) assert.ok(listed.includes("'"+file+"'"),file);
});
test("event alert summary handles off, partial, and all on",()=>{
  const code=source("alerts.js"), box=vm.createContext({});
  vm.runInContext(code.slice(0,code.indexOf("function receiveAlerts"))+";this.summarize=summarizeAlerts;this.cats=alertCategories",box);
  assert.equal(box.summarize({config:{lead:10,on:{}}}),"All off");
  assert.equal(box.summarize({config:{lead:5,on:{iss:true,starlink:true}}}),"2 of 6 on · 5 min");
  const allOn={};
  for (const [k] of box.cats) allOn[k]=true;
  assert.equal(box.summarize({config:{lead:30,on:allOn}}),"All on · 30 min");
});
test("outdoor rating scores ideal vs harsh days and explains why",()=>{
  const skyCode=source("sky.js"), cond=source("conditions.js"), box=vm.createContext({});
  vm.runInContext(skyCode.slice(skyCode.indexOf("function weatherCode"),skyCode.indexOf("var forecastUrl"))+cond.slice(0,cond.indexOf("function ratingCard"))+";this.rateOutdoor=rateOutdoor;this.rateSky=rateSky",box);
  const ideal=box.rateOutdoor({apparent_temperature:70,weather_code:0,cloud_cover:10,wind_speed_10m:5,wind_gusts_10m:8,dew_point_2m:50,visibility:16093,uv_index:2},{us_aqi:20,pm2_5:3},null);
  assert.equal(ideal.score,10);
  assert.equal(ideal.word,"Ideal");
  assert.match(ideal.summary,/Great outside/);
  const harsh=box.rateOutdoor({apparent_temperature:15,weather_code:95,cloud_cover:100,wind_speed_10m:28,wind_gusts_10m:45,dew_point_2m:75,visibility:800,uv_index:0},{us_aqi:180,pm2_5:90},null);
  assert.ok(harsh.score<=1,"expected <=1, got "+harsh.score);
  assert.equal(harsh.word,"Terrible");
  assert.match(harsh.summary,/Held back by/);
  const clearNight=box.rateSky({cloud_cover:5,weather_code:0,visibility:16093,wind_gusts_10m:8},{pm2_5:4},{light:8});
  assert.equal(clearNight.score,10);
  const badNight=box.rateSky({cloud_cover:95,weather_code:61,visibility:2000,wind_gusts_10m:35},{pm2_5:45},{light:95});
  assert.equal(badNight.score,0);
});
test("meteor showers sort chronologically from any date",()=>{
  const code=source("happenings.js"), box=vm.createContext({});
  vm.runInContext(code.slice(0,code.indexOf("function kpSummary"))+";this.nextShowers=nextShowers",box);
  const dec28=Date.UTC(2026,11,28,12,0,0);
  const top=box.nextShowers(dec28,2,()=>25);
  assert.equal(top[0].name,"Quadrantids");
  assert.equal(top[0].moon,25);
  assert.ok(top[0].peak>dec28 && top[1].peak>top[0].peak);
});
test("solar system model finds real Earth lineups and planet-planet alignments",()=>{
  const A=require("../docs/astronomy.js");
  const code=source("solar.js"), box=vm.createContext({Astronomy:A,Date});
  vm.runInContext(code.slice(0,code.indexOf("// Deterministic seeded"))+";this.solarPositions=solarPositions;this.active=activeSolarAlignments;this.upcoming=upcomingSolarAlignments",box);
  const dec29=Date.UTC(2026,11,29,13,0,0);
  const pos=box.solarPositions(new Date(dec29));
  assert.equal(Object.keys(pos.bodies).length,9);
  assert.ok(Number.isFinite(pos.moonLon));
  const list=box.upcoming(dec29);
  assert.ok(list.some(x=>x.title==="Jupiter opposition" && new Date(x.time).toISOString().startsWith("2027-02-11")));
  assert.ok(list.some(x=>x.title==="Mars opposition" && new Date(x.time).toISOString().startsWith("2027-02-19")));
  assert.ok(list.some(x=>x.title==="Mercury inferior conjunction" && new Date(x.time).toISOString().startsWith("2027-02-18")));
  const jupPos=box.solarPositions(new Date("2027-02-11T00:17:00Z"));
  const act=box.active(jupPos);
  assert.ok(act.lines.some(l=>l.kind==="earth" && l.bodies.includes("Jupiter") && l.diff<0.5));
});
test("collapsible section keys stay stable regardless of dynamic heading pills",()=>{
  const code=source("collapse.js"), box=vm.createContext({localStorage:{getItem:()=>null,setItem:()=>{}}});
  vm.runInContext(code.slice(0,code.indexOf("function setSectionFolded"))+";this.sectionKey=sectionKey",box);
  assert.equal(box.sectionKey("solar","sky","Solar system & alignments"),"solar");
  assert.equal(box.sectionKey("","markets","Americas"),"markets:americas");
  assert.equal(box.sectionKey("","sky","Moon & sun"),"sky:moon-sun");
});
test("solar labels fit inside planets, speed steps and date jump offsets work",()=>{
  const code=source("solar.js"), box=vm.createContext({Date});
  vm.runInContext(code.slice(0,code.indexOf("// Deterministic seeded"))+";this.bodies=solarBodies;this.label=solarLabelFor;this.color=solarLabelColor;this.step=solarSpeedStep;this.off=solarOffsetForDate",box);
  const measure=(text,px)=>text.length*px*0.6;
  const jup=box.bodies.find(b=>b.name==="Jupiter"), merc=box.bodies.find(b=>b.name==="Mercury");
  // Full name inside when it fits readably; otherwise unique initials inside.
  assert.equal(box.label(jup,40,measure).text,"Jupiter");
  assert.equal(box.label(merc,merc.size,measure).text,"Me");
  assert.ok(box.bodies.every(b=>b.size>=7.5),"planets scaled up");
  assert.equal(new Set(box.bodies.map(b=>b.short)).size,9,"initials unique");
  assert.equal(box.color("#f0d399"),"#17233a");
  assert.equal(box.color("#5a86ff"),"#ffffff");
  assert.equal(box.step(0.25),0.5); assert.equal(box.step(1),2);
  assert.equal(box.step(4),8); assert.equal(box.step(16),32);
  assert.equal(box.step("bogus"),2);
  const base=Date.UTC(2026,11,30,18,0,0);
  assert.equal(box.off(base,"2026-12-30"),0);
  assert.equal(box.off(base,"2027-01-29"),30);
  assert.equal(box.off(base,"2026-12-01"),-29);
  assert.equal(box.off(base,"not-a-date"),null);
  assert.match(code,/solar-jump-days/); assert.match(code,/solar-jump-date/);
  assert.match(code,/solar-speed/); assert.match(code,/Reset to today/);
});

test("OTA manifest hashes match the web files and update logic is sane",()=>{
  const crypto=require("node:crypto");
  const manifest=JSON.parse(source("version.json"));
  assert.ok(manifest.webBuild>=1);
  assert.equal(manifest.nativeVersionCode,18);
  for(const f of manifest.files){
    const data=fs.readFileSync(path.join(__dirname,"../docs",f.name));
    assert.equal(data.length,f.size,f.name);
    assert.equal(crypto.createHash("sha256").update(data).digest("hex"),f.sha256,f.name);
  }
  const listed=new Set(manifest.files.map(f=>f.name));
  for(const name of fs.readdirSync(path.join(__dirname,"../docs")))
    if(name!=="version.json") assert.ok(listed.has(name),name+" missing from version.json; run node scripts/version.mjs");
  const box=vm.createContext({});
  vm.runInContext(source("update.js")+";this.due=skyUpdateDue;this.newer=skyNewerBuild",box);
  assert.equal(box.due(0,1000,3600000),true);
  assert.equal(box.due(1000,2000,3600000),false);
  assert.equal(box.newer(3,2),true); assert.equal(box.newer(2,2),false);
});

test("compass arrows use relative bearing and real device headings",()=>{
  const box=vm.createContext({});
  vm.runInContext(source("compass.js")+";this.rel=compassRelative;this.head=compassHeadingFrom;this.smooth=compassSmooth;this.delta=compassDelta",box);
  assert.equal(box.rel(90,90),0);          // facing it: arrow straight up
  assert.equal(box.rel(90,0),90);          // facing north, object east: arrow right
  assert.equal(box.rel(0,90),270);
  assert.equal(box.head({webkitCompassHeading:45}),45);          // iOS
  assert.equal(box.head({absolute:true,alpha:270}),90);          // Android absolute
  assert.equal(box.head({alpha:270}),null);                      // relative alpha is not a compass
  assert.equal(box.head({webkitCompassHeading:350},90),80);      // screen rotation applied
  assert.ok(box.smooth(350,10)>350);                             // eases across north, shortest arc
  assert.equal(box.delta(350,10),20);
  const code=source("compass.js");
  assert.match(code,/requestPermission/); assert.match(code,/compass-arrows/);
  assert.match(source("app.js"),/compassDecorate\(s,p\)/); assert.match(code,/compassArrow\(v\.azimuth/);
  assert.match(source("passes.js"),/compassArrow\(pass\.azimuth/);
  assert.match(source("details.js"),/compassArrow\(w\.azimuth/);
});

test("OTA force check, manual button, and cache bypass are wired",()=>{
  const update=fs.readFileSync(path.join(__dirname,"../android/src/Update.java"),"utf8");
  const main=fs.readFileSync(path.join(__dirname,"../android/src/Main.java"),"utf8");
  assert.match(update,/check\(Context c, boolean force/);
  assert.match(update,/if \(!force &&/);                       // cold launch/manual never throttled
  assert.ok(update.indexOf('putLong("lastCheck"')>update.indexOf('version.json?t='),"stamp only after fetch");
  assert.match(update,/name \+ "\?v=" \+ build/);              // CDN cache-bust per build
  assert.match(main,/checkForUpdates\(true, false\).*cold launch/);
  assert.match(main,/LOAD_NO_CACHE/);                            // intercept cannot be bypassed by cache
  assert.match(update,/clearCache\(true\)/);
  assert.match(main,/checkUpdates\(\)/);                        // bridge for the button
  assert.match(update,/up to date \(web build/);
  assert.match(source("index.html"),/id="check-updates"/);
  assert.match(source("app.js"),/native\.checkUpdates/);
  assert.match(source("update.js"),/skyCheckForUpdates/);
  assert.ok(source("update.js").indexOf("setItem(CHECK")>source("update.js").indexOf("await res.json()"));
});

test("shared header and pull-to-refresh cover every tab",()=>{
  const box=vm.createContext({});
  vm.runInContext(source("pull-refresh.js").split("let pullStartY")[0]+";this.should=pullShouldRefresh",box);
  assert.equal(box.should(0,80,0),true);
  assert.equal(box.should(0,60,0),false);   // below threshold
  assert.equal(box.should(0,120,40),false); // not at top
  assert.match(source("index.html"),/id="app-header"/);
  assert.match(source("index.html"),/pull-refresh\.js/);
  assert.doesNotMatch(source("navigation.js"),/picker.*hidden/);
  assert.match(source("pull-refresh.js"),/loadMarkets/);
  assert.match(source("pull-refresh.js"),/loadReading\(true\)/);
  assert.match(source("sky.css"),/#app-header \{position:sticky/);
});
