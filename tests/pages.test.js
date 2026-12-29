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
