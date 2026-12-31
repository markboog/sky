const el = id => document.getElementById(id);
const native = window.SkyAndroid;
let places = JSON.parse(localStorage.getItem('places') || '[]');
let selected = Number(localStorage.getItem('selected')) || 0;
let zone, generation = 0;
const cacheKey = p => 'weather:' + p.lat + ',' + p.lon;
function text(id, value) { el(id).textContent = value; }
function time(ms, date=false) {
  if (!ms) return 'Unavailable';
  const opts = {timeZone:zone, hour:'numeric', minute:'2-digit'};
  if (date) opts.weekday = 'short';
  return new Date(ms).toLocaleString('en-US',opts);
}
function clock() {
  text('clock',time(Date.now())+' '+new Date().toLocaleTimeString('en-US',{timeZone:zone,timeZoneName:'short'}).split(' ').pop());
  text('date',new Date().toLocaleDateString('en-US',{timeZone:zone,weekday:'long',month:'long',day:'numeric'}));
}
function part(tag, value, name) {
  const node=document.createElement(tag);
  node.textContent=value;
  if (name) node.className=name;
  return node;
}
/** Colours a time by whether it is past, happening now or still to come. A single moment counts as now for ten minutes. */
function timed(node, start, end=start+600000) {
  if (!start) return node;
  node.dataset.start=start;
  node.dataset.end=end;
  colorTime(node,Date.now());
  return node;
}
function colorTime(node, now) {
  const state=now>=node.dataset.end ? 'past' : now>=node.dataset.start ? 'now' : 'future';
  if (node.dataset.when!==state) node.dataset.when=state;
}
setInterval(()=>{
  const now=Date.now();
  document.querySelectorAll('[data-start]').forEach(node=>colorTime(node,now));
},1000);
/** Weather saved by an older version has no day or night mark. */
function isDay(mark, seconds) {
  if (mark!==undefined) return mark===1;
  const hour=Number(new Date(seconds*1000).toLocaleTimeString('en-US',{timeZone:zone,hour:'numeric',hourCycle:'h23'}));
  return hour>=7 && hour<19;
}
function rows(id, data) {
  const box = el(id);
  box.replaceChildren();
  for (const pair of data) {
    const row = document.createElement('div');
    row.className = 'row';
    for (const value of pair) {
      const span = document.createElement('span');
      span.textContent = value;
      row.append(span);
    }
    box.append(row);
  }
}
const moonPhoto = new Image();
moonPhoto.src = 'Moon.jpg';
function drawMoon(angle, canvas=el('disk')) {
  const ctx = canvas.getContext('2d');
  if (!moonPhoto.naturalWidth) {
    moonPhoto.addEventListener('load',()=>drawMoon(angle,canvas),{once:true});
    return;
  }
  ctx.setTransform(canvas.width/240,0,0,canvas.width/240,0,0);
  const radius = 120;
  ctx.clearRect(0,0,240,240);
  ctx.save();
  ctx.beginPath();
  ctx.arc(radius,radius,radius,0,Math.PI*2);
  ctx.clip();
  ctx.drawImage(moonPhoto,0,0,240,240);
  const a = angle*Math.PI/180;
  const side = angle<180 ? 1 : -1;
  ctx.fillStyle='rgba(5,12,24,0.87)';
  for(let y=0;y<240;y++) {
    const edge = Math.sqrt(radius*radius-(y-radius)**2);
    const end = radius+side*edge*Math.cos(a);
    ctx.fillRect(side===1 ? 0 : end,y,side===1 ? end : 240-end,1);
  }
  ctx.restore();
}
let lastRender;
function render(p, weather) {
  zone = weather?.timezone || p.zone;
  clock();
  const s = sky(p.lat,p.lon,Date.now());
  lastRender = {p,s,weather};
  if (native) native.sky(p.lat,p.lon,JSON.stringify(s));
  drawMoon(s.angle);
  text('moon',s.phase+' · '+s.light+'% lit');
  rows('times',[['Sunrise',time(s.sunrise,true)],['Sunset',time(s.sunset,true)],
    ['Moonrise',time(s.moonrise,true)],['Moonset',time(s.moonset,true)]]);
  ['sunrise','sunset','crescent','crescent'].forEach((name,i)=>{
    const row=el('times').children[i];
    row.firstChild.prepend(icon(name));
    const when=s[['sunrise','sunset','moonrise','moonset'][i]];
    if (when) row.firstChild.append(compassArrow(where(['Sun','Sun','Moon','Moon'][i],p,when).azimuth,row.firstChild.textContent));
    timed(row.lastChild,s[['sunrise','sunset','moonrise','moonset'][i]]);
  });
  rows('planets',s.planets.map(v=>[v.body+' · '+v.direction,time(v.from)+' – '+time(v.until)]));
  s.planets.forEach((v,i)=>{
    const photo=document.createElement('img');
    photo.src=v.body+'.jpg';
    photo.alt='';
    el('planets').children[i].children[0].append(compassArrow(v.azimuth,v.body+' '+v.direction));
    timed(el('planets').children[i].lastChild,v.from,v.until);
    el('planets').children[i].prepend(photo);
  });
  if (!s.planets.length) text('planets','No bright planets in the viewing window.');

  rows('events',s.events.map(v=>[v.name,time(v.time,true)]));
  s.events.forEach((v,i)=>{
    const row=el('events').children[i];
    row.firstChild.prepend(icon('star'));
    if (v.azimuth!==undefined) row.firstChild.append(compassArrow(v.azimuth,v.name));
    timed(row.lastChild,v.time);
  });
  if (!s.events.length) text('events','No major moon or planetary events found.');
  watchSky(s,p);
  renderAlerts();
  renderConditions(weather,s);
  skyDetails(s,p);
  showGlance();
  showAgenda();
  const c = weather?.current, days = weather?.daily;
  const kind = c ? weatherIcon(c.weather_code,isDay(c.is_day,c.time)) : '';
  el('now').dataset.sky=kind;
  el('now-icon').replaceChildren(...(kind ? [icon(kind)] : []));
  text('temp',c ? Math.round(c.temperature_2m)+'°' : '—');
  text('conditions',c ? weatherCode(c.weather_code) : 'Weather unavailable');
  text('range',days?.time?.length ? 'High '+Math.round(days.temperature_2m_max[0])+'° · Low '+Math.round(days.temperature_2m_min[0])+'°' : '');
  el('stats').replaceChildren(...(c ? [['heat','Feels like',Math.round(c.apparent_temperature)+'°'],['wind','Wind',Math.round(c.wind_speed_10m)+' mph'],
    ['drop','Humidity',c.relative_humidity_2m+'%'],['clouds','Clouds',c.cloud_cover+'%']] : []).map(([name,label,value])=>{
    const words=part('div','');
    words.append(part('small',label),part('b',value));
    const tile=part('div','','tile');
    tile.append(icon(name),words);
    return tile;
  }));
  text('updated', c ? 'Weather as of '+time(c.time*1000,true) : 'Sky calculated locally');
  el('hours').replaceChildren();
  const low=Math.min(...(days?.temperature_2m_min || [])), high=Math.max(...(days?.temperature_2m_max || []));
  el('week').replaceChildren(...(days?.time || []).map((t,i)=>{
    const min=days.temperature_2m_min[i], max=days.temperature_2m_max[i], wet=days.precipitation_probability_max?.[i];
    const row=part('div','','day'+(i ? '' : ' today')), name=part('div',''), bar=part('div','','bar'), fill=part('i','');
    name.append(part('b',i ? new Date(t*1000).toLocaleDateString('en-US',{timeZone:zone,weekday:'short'}) : 'Today'),part('small',weatherCode(days.weather_code[i])));
    fill.style.left=(min-low)/((high-low)||1)*100+'%';
    fill.style.right=(high-max)/((high-low)||1)*100+'%';
    bar.append(fill);
    row.append(name,icon(weatherIcon(days.weather_code[i])),part('span',wet>=10 ? wet+'%' : '','wet'),part('span',Math.round(min)+'°','low'),bar,part('b',Math.round(max)+'°'));
    return row;
  }));
  if (weather?.hourly) Array.from(el('week').children).forEach((row,i)=>expandable(row,panel=>dayDetails(panel,weather,i)));
  if (!weather?.hourly) return;
  const h = weather.hourly;
  const start = Math.max(0,h.time.findIndex(t=>(t+3600)*1000>Date.now()));
  h.time.slice(start,start+24).forEach((t,index)=>el('hours').append(hourCard(h,index+start,index ? '' : 'Now')));
}
async function request(url) {
  if (native) {
    const id = ++requestId;
    return new Promise((resolve,reject)=>{
      callbacks[id] = data => data ? resolve(data) : reject(new Error('Offline'));
      native.fetch(url,id);
    });
  }
  const response = await fetch(url,{signal:AbortSignal.timeout(15000)});
  if (!response.ok) throw new Error('Offline');
  return response.json();
}
let requestId = 0;
const callbacks = {};
function receive(id,data) {
  callbacks[id]?.(data);
  delete callbacks[id];
}
async function refresh() {
  const p = places[selected], id = ++generation;
  if (!p) return;
  const cached = JSON.parse(localStorage.getItem(cacheKey(p)) || 'null');
  if (native) native.select(p.lat,p.lon);
  render(p,cached);
  loadAirQuality(p);
  text('status','Updating weather…');
  try {
    const w = await request(forecastUrl+'&timezone=auto&latitude='+p.lat+'&longitude='+p.lon);
    if (id !== generation) return;
    if (!w.current || !w.hourly) throw new Error('Missing data');
    p.zone = w.timezone;
    localStorage.setItem('places',JSON.stringify(places));
    localStorage.setItem(cacheKey(p),JSON.stringify(w));
    render(p,w);
    text('status','');
    if (native) native.weather(p.lat,p.lon,JSON.stringify(w.current));
  } catch {
    if (id === generation) text('status',cached ? 'Offline · showing saved weather' : 'Weather unavailable · tap refresh to retry');
  }
}
function save() {
  localStorage.setItem('places',JSON.stringify(places));
  localStorage.setItem('selected',selected);
  el('places').replaceChildren(...places.map((p,i)=>new Option(p.name,i)));
  el('places').value = selected;
  el('places').disabled=false;
  el('rename').disabled=false;
  el('remove').disabled=false;
  el('manage').hidden = true;
  document.body.classList.remove('empty');
  refresh();
}
function add(p) {
  selected = places.findIndex(x=>x.lat===p.lat && x.lon===p.lon);
  if (selected<0) selected=places.push(p)-1;
  save();
}
function located(lat,lon) {
  if (lat === null) return text('status','Location unavailable. Search by city instead.');
  add({name:'My location',lat,lon,zone:Intl.DateTimeFormat().resolvedOptions().timeZone});
}
el('places').onchange = e => {selected=Number(e.target.value);save();};
el('refresh').onclick = refresh;
el('add').onclick = ()=>{el('manage').hidden=!el('manage').hidden;};
el('gps').onclick = ()=>{
  text('status','Requesting location…');
  if (native) native.locate();
  else navigator.geolocation.getCurrentPosition(p=>located(p.coords.latitude,p.coords.longitude),()=>located(null),{timeout:15000});
};
el('rename').onclick = ()=>{
  const name=prompt('Location name',places[selected].name)?.trim();
  if(name) {places[selected].name=name;save();}
};
el('remove').onclick = ()=>{
  if(places.length===1) return text('status','Add another location first.');
  if(confirm('Remove '+places[selected].name+'?')) {
    localStorage.removeItem(cacheKey(places[selected]));
    places.splice(selected,1);
    selected=0;
    save();
  }
};
el('search').onsubmit = async e=>{
  e.preventDefault();
  const box=el('results');
  box.textContent='Searching…';
  try {
    const data=await request('https://geocoding-api.open-meteo.com/v1/search?count=8&name='+encodeURIComponent(el('query').value.trim()));
    box.replaceChildren();
    for (const r of data.results || []) {
      const button=document.createElement('button');
      button.textContent=[r.name,r.admin1,r.country].filter(Boolean).join(', ');
      button.onclick=()=>add({name:button.textContent,lat:r.latitude,lon:r.longitude,zone:r.timezone});
      box.append(button);
    }
    if (!box.children.length) box.textContent='No matches. Try a nearby city.';
  } catch {box.textContent='Search unavailable. Try again later.';}
};
if (native && native.pin) {
  el('pin').hidden=false;
  el('pin').onclick=()=>native.pin();
}
/** Called by the last script, once every page can draw itself. */
function start() {
  if (places.length) save();
  else {
    el('manage').hidden=false;
    el('places').replaceChildren(new Option('Choose a location',''));
    el('places').disabled=true;
    el('rename').disabled=true;
    el('remove').disabled=true;
    document.body.classList.add('empty');
    text('status','Search for a city or use your location to start.');
  }
}
setInterval(clock,1000);
setInterval(refresh,1800000);
if (!native && location.protocol==='https:' && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');

