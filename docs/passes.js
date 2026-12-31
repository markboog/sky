const orbitSources = {
  ISS:"https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE",
  Starlink:"https://celestrak.org/NORAD/elements/supplemental/sup-gp.php?FILE=starlink&FORMAT=tle"
};
const orbitCache = new Map();
async function elements(group) {
  const cached=orbitCache.get(group);
  if (cached && Date.now()-cached.at<7200000) return cached.value;
  const url=orbitSources[group];
  const key="orbits:v2:"+group;
  const now=Date.now();
  let value=null;
  try { value=localStorage.getItem(key); } catch {}
  const freshMs=group==="Starlink" ? 21600000 : 7200000;
  let age=Infinity, sinceAttempt=Infinity;
  try {
    age=now-Number(localStorage.getItem(key+":updated"));
    sinceAttempt=now-Number(localStorage.getItem(key+":attempt"));
  } catch {}
  // When Android caches orbits natively on disk, let Orbits.java manage freshness & fallback mirrors.
  if (native?.orbits || (age>=freshMs && sinceAttempt>=7200000)) {
    try { localStorage.setItem(key+":attempt",String(now)); } catch {}
    try {
      value=await downloadElements(group,url);
      if (value && value.length<250000) {
        try { localStorage.setItem(key,value); localStorage.setItem(key+":updated",String(now)); } catch {}
      }
    } catch (error) {
      if (!value) throw error;
    }
  }
  if (!value) throw Error("No orbital data");
  const lines=value.trim().split(/\r?\n/);
  const records=[];
  for(let i=0;i+2<lines.length;i+=3) {
    const line=lines[i+1],other=lines[i+2];
    if(!line.startsWith("1 ") || !other.startsWith("2 ")) continue;
    const launch=line.slice(9,14);
    if(group==="Starlink" && (!/^\d{5}$/.test(launch)||!lines[i].trim().startsWith("STARLINK"))) continue;
    records.push({launch,line,other});
  }
  if (!records.length) throw Error("No orbital data");
  const latest=records.reduce((a,b)=>a.launch>b.launch?a:b).launch;
  let selected=records.filter(r=>r.launch===latest).slice(0,40).map(r=>satellite.twoline2satrec(r.line,r.other));
  let fresh=selected.filter(r=>Math.abs(r.jdsatepoch-satellite.jday(new Date()))<5);
  if (group==="Starlink" && fresh.length<2) {
    fresh=records.slice(0,40).map(r=>satellite.twoline2satrec(r.line,r.other)).filter(r=>Math.abs(r.jdsatepoch-satellite.jday(new Date()))<7);
  }
  if(!fresh.length) throw Error("Stale orbital data");
  orbitCache.set(group,{at:Date.now(),value:fresh});
  return fresh;
}
async function downloadElements(group,url) {
  let value;
  if (native?.orbits) {
    const id=++requestId;
    value=await new Promise((resolve,reject)=>{
      callbacks[id]=data=>data ? resolve(data) : reject(Error("Unavailable"));
      native.orbits(group,id);
    });
  } else {
    const res=await fetch(url,{signal:AbortSignal.timeout(18000)});
    if (!res.ok) throw Error("Unavailable");
    value=await res.text();
  }
  return value;
}
function visiblePasses(group,records,p,now) {
  const rad=Math.PI/180, observer={latitude:p.lat*rad,longitude:p.lon*rad,height:0};
  const directions=["N","NE","E","SE","S","SW","W","NW"];
  const windows=[];
  const step=30000;
  const dark=[];
  for(let ms=now;ms<now+48*3600000;ms+=step) {
    const date=new Date(ms), gmst=satellite.gstime(date);
    const sun=satellite.sunPos(satellite.jday(date)).rsun;
    const hour=gmst+observer.longitude-Math.atan2(sun[1],sun[0]);
    const altitude=Math.sin(observer.latitude)*sun[2]+Math.cos(observer.latitude)*Math.hypot(sun[0],sun[1])*Math.cos(hour);
    if(altitude<Math.sin(-6*rad)) dark.push({date,ms,gmst,sun});
  }
  for(const record of records) {
    let window;
    for(const {date,ms,gmst,sun} of dark) {
      const pos=satellite.propagate(record,date)?.position;
      if(!pos) continue;
      const along=pos.x*sun[0]+pos.y*sun[1]+pos.z*sun[2];
      if(along<0 && pos.x**2+pos.y**2+pos.z**2-along**2<6378**2) continue;
      const view=satellite.ecfToLookAngles(observer,satellite.eciToEcf(pos,gmst));
      const height=view.elevation/rad;
      if(height<15) continue;
      if(!window || ms-window.end>step) {
        window={start:ms,end:ms,peak:height,azimuth:Math.round(view.azimuth/rad),direction:directions[Math.round(view.azimuth/rad/45)%8],count:1};
        windows.push(window);
      }
      window.end=ms;
      window.peak=Math.max(window.peak,height);
    }
  }
  const grouped=[];
  for(const w of windows.sort((a,b)=>a.start-b.start)) {
    const prev=grouped.at(-1);
    if(group==="Starlink" && prev && w.start-prev.start<=180000 && w.direction===prev.direction) {
      prev.count++;
      prev.end=Math.max(prev.end,w.end);
      prev.peak=Math.max(prev.peak,w.peak);
    } else grouped.push(w);
  }
  return grouped.filter(w=>w.end>w.start && (group==="ISS"||w.count>=2)).slice(0,4);
}
let passGeneration=0;
async function loadPasses(p) {
  const id=++passGeneration;
  text("pass-list","Checking passes…");
  const result=await Promise.allSettled(Object.keys(orbitSources).map(async group=>{
    const data=await elements(group);
    return visiblePasses(group,data,p,Date.now());
  }));
  if(id!==passGeneration) return;
  const box=el("pass-list");
  box.replaceChildren();
  result.forEach((res,i)=>{
    const group=i===0?"ISS":"Starlink";
    if(res.status==="fulfilled") savePassAlerts(group,res.value);
    if(res.status!=="fulfilled" || !res.value.length) {
      const info=document.createElement("p");
      info.textContent=group+(res.status==="fulfilled"?" · No qualifying passes in 48 hours":" · Orbital data unavailable");
      box.append(info);
      return;
    }
    for(const pass of res.value) {
      const label=group+(i?" · "+pass.count+" satellites":"")+" · "+pass.direction;
      const row=document.createElement("div");
      row.className="row";
      const date=document.createElement("span");
      date.textContent=time(pass.start,true)+" · "+Math.round(pass.peak)+"° max";
      const name=document.createElement("span");
      name.append(icon("satellite"),label,compassArrow(pass.azimuth,label));
      timed(date,pass.start,pass.end);
      row.append(name,date);
      box.append(row);
      watchRow(row,label,pass.start);
    }
  });
}
