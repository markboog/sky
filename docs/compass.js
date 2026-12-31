// Compass arrows beside anything with a direction. The arrow shows the
// relative bearing: turn the phone and it lines up (points straight up)
// when you are facing the object. Toggle persists; no compass = no arrows.
const compassNormalize=deg=>((deg%360)+360)%360;
const compassRelative=(azimuth,heading)=>compassNormalize(azimuth-heading);
/** Shortest signed turn from one heading to another, -180..180. */
const compassDelta=(from,to)=>((to-from+540)%360)-180;
/** Ease a displayed heading toward the target along the shortest arc. */
const compassSmooth=(shown,target,factor=.18)=>compassNormalize(shown+compassDelta(shown,target)*factor);
/** Heading (degrees clockwise from north) from a deviceorientation event, or null. */
function compassHeadingFrom(event,screenAngle=0) {
  if (!event) return null;
  let heading=null;
  if (Number.isFinite(event.webkitCompassHeading)) heading=event.webkitCompassHeading; // iOS Safari
  else if (event.absolute && Number.isFinite(event.alpha)) heading=360-event.alpha; // Android absolute
  else if (Number.isFinite(event.alpha) && event.compassAbsolute) heading=360-event.alpha;
  return heading===null ? null : compassNormalize(heading+screenAngle);
}
const compassState={enabled:true,heading:null,shown:null,listening:false,supported:typeof window!=="undefined" && "DeviceOrientationEvent" in window};
try { compassState.enabled=localStorage.getItem("compass-arrows")!=="off"; } catch {}
function compassScreenAngle() {
  return (typeof screen!=="undefined" && screen.orientation && Number(screen.orientation.angle)) || 0;
}
function compassStatusText(live) {
  if (!compassState.supported) return "No compass on this device";
  if (!compassState.enabled) return "Arrows off";
  if (!live) return "Tap the compass to allow motion access";
  const facing=["N","NE","E","SE","S","SW","W","NW"][Math.round(compassState.heading/45)%8];
  return "Facing "+facing+" · arrows line up as you turn";
}
function compassPaintArrow(arrow,live) {
  const azimuth=Number(arrow.dataset.azimuth);
  if (!Number.isFinite(azimuth)) return;
  const relative=live ? compassRelative(azimuth,compassState.shown ?? compassState.heading) : azimuth;
  arrow.style.transform=`rotate(${relative}deg)`;
  arrow.classList.toggle("aligned",live && Math.abs(compassDelta(0,relative))<=10);
}
function compassPaint() {
  const live=compassState.enabled && compassState.heading!==null;
  document.body.classList.toggle("compass-live",live);
  document.body.classList.toggle("compass-off",!compassState.enabled);
  document.querySelectorAll(".compass-arrow").forEach(arrow=>compassPaintArrow(arrow,live));
  const dial=document.querySelector(".compass-dial-needle");
  if (dial && live) dial.style.transform=`rotate(${-compassState.shown}deg)`;
  const status=document.querySelector(".compass-status");
  if (status) status.textContent=compassStatusText(live);
}
let compassFrame=0;
function compassTick() {
  compassFrame=0;
  if (compassState.heading===null) return;
  compassState.shown=compassState.shown===null ? compassState.heading
    : compassSmooth(compassState.shown,compassState.heading);
  compassPaint();
  if (Math.abs(compassDelta(compassState.shown,compassState.heading))>.05)
    compassFrame=requestAnimationFrame(compassTick);
}
function compassOnEvent(event) {
  const heading=compassHeadingFrom(event,compassScreenAngle());
  if (heading===null) return;
  compassState.heading=heading;
  if (!compassFrame) compassFrame=requestAnimationFrame(compassTick);
}
async function compassPermission() {
  const request=window.DeviceOrientationEvent.requestPermission;
  if (typeof request!=="function") return true;
  try { return await request.call(window.DeviceOrientationEvent)==="granted"; }
  catch { return false; }
}
const compassCanStart=()=>compassState.supported && !compassState.listening && compassState.enabled;
async function compassStart() {
  if (!compassCanStart()) { compassPaint(); return; }
  if (!await compassPermission()) { compassPaint(); return; }
  compassState.listening=true;
  window.addEventListener("deviceorientationabsolute",compassOnEvent,true);
  window.addEventListener("deviceorientation",compassOnEvent,true);
  compassPaint();
}
/** Arrows beside sun/moon times, planets and directional events. */
function compassDecorate(s,p) {
  const bodies=["Sun","Sun","Moon","Moon"], keys=["sunrise","sunset","moonrise","moonset"];
  Array.from(el("times").children).forEach((row,i)=>{
    if (s[keys[i]]) row.firstChild.append(compassArrow(where(bodies[i],p,s[keys[i]]).azimuth,row.firstChild.textContent));
  });
  s.planets.forEach((v,i)=>el("planets").children[i]?.children[0]
    .append(compassArrow(v.azimuth,v.body+" "+v.direction)));
  s.events.forEach((v,i)=>{
    if (v.azimuth!==undefined) el("events").children[i]?.firstChild.append(compassArrow(v.azimuth,v.name));
  });
}
function compassStop() {
  compassState.listening=false;
  window.removeEventListener("deviceorientationabsolute",compassOnEvent,true);
  window.removeEventListener("deviceorientation",compassOnEvent,true);
  compassState.heading=compassState.shown=null;
  compassPaint();
}
/** Small needle that points toward azimuth relative to where the phone faces. */
function compassArrow(azimuth,label) {
  const arrow=document.createElement("span");
  arrow.className="compass-arrow";
  arrow.dataset.azimuth=azimuth;
  arrow.title=label ? "Compass: "+label : "Compass direction";
  arrow.setAttribute("aria-hidden","true");
  arrow.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path class="needle-n" d="M12 1.5 15.5 12 12 10 8.5 12z"/><path class="needle-s" d="M12 22.5 8.5 12 12 14 15.5 12z"/></svg>';
  requestAnimationFrame(compassPaint);
  return arrow;
}
/** Toggle bar at the top of the Sky tab. */
function compassBar() {
  const bar=document.createElement("div");
  bar.className="compass-bar";
  const dial=document.createElement("button");
  dial.type="button";
  dial.className="compass-dial";
  dial.setAttribute("aria-label","Allow compass access");
  dial.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" class="dial-ring"/><g class="compass-dial-needle"><path class="needle-n" d="M12 3 14.6 12 12 10.6 9.4 12z"/><path class="needle-s" d="M12 21 9.4 12 12 13.4 14.6 12z"/></g></svg>';
  dial.onclick=()=>compassStart();
  const words=document.createElement("div");
  words.className="compass-words";
  const title=document.createElement("b"); title.textContent="Compass arrows";
  const status=document.createElement("small"); status.className="compass-status";
  words.append(title,status);
  const toggle=document.createElement("input");
  toggle.type="checkbox"; toggle.role="switch"; toggle.className="switch";
  toggle.checked=compassState.enabled;
  toggle.setAttribute("aria-label","Compass arrows");
  toggle.disabled=!compassState.supported;
  toggle.onchange=()=>{
    compassState.enabled=toggle.checked;
    try { localStorage.setItem("compass-arrows",toggle.checked?"on":"off"); } catch {}
    if (toggle.checked) compassStart(); else compassStop();
  };
  bar.append(dial,words,toggle);
  return bar;
}
if (typeof document!=="undefined") {
  const host=document.querySelector("#sky-rating");
  if (host) host.append(compassBar());
  // Android needs no permission prompt; iOS waits for the dial tap (gesture).
  if (compassState.enabled && typeof window.DeviceOrientationEvent?.requestPermission!=="function") compassStart();
  else compassPaint();
}
if (typeof module!=="undefined") module.exports={compassNormalize,compassRelative,compassDelta,compassSmooth,compassHeadingFrom};
