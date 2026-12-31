// Sky's own solid icons. Weather art is coloured; interface icons take the text colour.
const SVG="http://www.w3.org/2000/svg";
const rays=(x,y,r,n,color)=>Array.from({length:n},(_,i)=>`<rect x="${x-2.5}" y="${y-r-10}" width="5" height="8" rx="2.5" fill="${color}" transform="rotate(${i*360/n} ${x} ${y})"/>`).join("");
const sunArt=(x,y,r)=>rays(x,y,r,8,"#ffb52e")+`<circle cx="${x}" cy="${y}" r="${r}" fill="#ffc94a"/><circle cx="${x-r*.25}" cy="${y-r*.25}" r="${r*.55}" fill="#ffdd82"/>`;
const moonArt=(x,y,k)=>`<path transform="translate(${x} ${y}) scale(${k})" d="M6-20A21 21 0 1 0 20 8 17 17 0 0 1 6-20z" fill="#ffe3a1"/>`;
const starArt=(x,y,k)=>`<path transform="translate(${x} ${y}) scale(${k})" d="M0-5 1.5-1.5 5 0 1.5 1.5 0 5-1.5 1.5-5 0-1.5-1.5z" fill="#fff4d2"/>`;
const cloudArt=(y,front,shade)=>`<g transform="translate(0 ${y})"><g fill="${shade}"><circle cx="19" cy="38" r="11"/><circle cx="33" cy="29" r="15"/><circle cx="48" cy="38" r="11"/><rect x="19" y="34" width="29" height="15" rx="3"/></g>
  <g fill="${front}"><circle cx="19" cy="36" r="9.5"/><circle cx="32" cy="27.5" r="13"/><circle cx="46.5" cy="36" r="9"/><rect x="19" y="31" width="27" height="13" rx="4"/></g></g>`;
const drops=(xs,y,h)=>xs.map(x=>`<rect x="${x}" y="${y}" width="5" height="${h}" rx="2.5" fill="#55b4ff" transform="rotate(16 ${x} ${y})"/>`).join("");
const flakes=points=>points.map(([x,y])=>`<g fill="#e8f6ff"><circle cx="${x}" cy="${y}" r="3.6"/></g>`).join("");
const light=["#eef5ff","#bccfe8"], dull=["#b9c8dc","#8ea1bb"], dark=["#8d9eb8","#667792"];
const weatherArt={
  sun:sunArt(32,32,15),
  moon:moonArt(30,33,1.05)+starArt(49,16,1.1)+starArt(55,31,.7),
  partlySun:sunArt(42,21,10.5)+cloudArt(7,...light),
  partlyMoon:moonArt(42,22,.78)+starArt(58,10,.7)+cloudArt(7,...light),
  cloud:cloudArt(2,...dull),
  fog:cloudArt(-7,...light)+`<g fill="#a9bad1"><rect x="10" y="47" width="36" height="5" rx="2.5"/><rect x="20" y="56" width="34" height="5" rx="2.5"/></g>`,
  drizzle:cloudArt(-5,...light)+drops([22,36,50],49,8),
  rain:cloudArt(-7,...dull)+drops([18,29,40,51],46,15),
  sleet:cloudArt(-7,...dull)+drops([20,44],46,14)+flakes([[33,51],[33,60]]),
  snow:cloudArt(-7,...light)+flakes([[18,50],[32,49],[46,50],[25,59],[39,59]]),
  storm:cloudArt(-7,...dark)+`<path d="M35 38 22 53h9l-4 11 15-16h-9l5-10z" fill="#ffd042"/>`+drops([50],46,12)
};
const bold='fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"';

const horizon='<rect x="1" y="18.5" width="22" height="3.6" rx="1.8"/>';
const arrow=up=>`<path d="${up?"M12 1 17 6.8H13.9V10.5H10.1V6.8H7z":"M12 10.5 7 4.7H10.1V1H13.9V4.7H17z"}"/>`;
const interfaceArt={
  plus:`<path d="M12 4v16M4 12h16" ${bold}/>`,
  close:`<path d="M5.5 5.5l13 13M18.5 5.5l-13 13" ${bold}/>`,
  back:`<path d="M15 4.5 7.5 12 15 19.5" ${bold}/>`,
  next:`<path d="M9 4.5 16.5 12 9 19.5" ${bold}/>`,
  refresh:`<path d="M19 8.5A8.2 8.2 0 1 0 20.2 13" ${bold}/><path d="M22.5 2.5v9h-9z"/>`,
  place:'<path fill-rule="evenodd" d="M12 1a8.5 8.5 0 0 0-8.5 8.5C3.5 15.5 12 23 12 23s8.5-7.5 8.5-13.5A8.5 8.5 0 0 0 12 1zm0 12a3.6 3.6 0 1 1 0-7.2 3.6 3.6 0 0 1 0 7.2z"/>',
  calendar:'<path fill-rule="evenodd" d="M6 1.5A1.8 1.8 0 0 1 9 2.8V4h6V2.8a1.8 1.8 0 0 1 3.2 0V4H19a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h.4V2.8A1.8 1.8 0 0 1 6 1.5zM5 10v8.4c0 .3.3.6.6.6h12.8c.3 0 .6-.3.6-.6V10z"/><rect x="7" y="12" width="4.2" height="4.2" rx="1"/>',
  bell:'<path d="M12 1.5A7 7 0 0 0 5 8.500V13l-2 3.200A1.200 1.200 0 0 0 4 18h16a1.200 1.200 0 0 0 1-1.800L19 13V8.500a7 7 0 0 0-7-7zM8.800 19.500a3.300 3.300 0 0 0 6.400 0z"/>',
  edit:'<path d="M15.500 2.800a2.800 2.800 0 0 1 4 0l1.700 1.700a2.800 2.800 0 0 1 0 4l-1.900 1.900-5.700-5.700zM12.200 6.100l5.700 5.700L8.400 21.300 2 22l.7-6.400z"/>',
  trash:'<path d="M9 1.500h6L16 3.500h4.500a1.500 1.500 0 0 1 0 3h-17a1.500 1.500 0 0 1 0-3H8zM5 8h14l-1 12.200a2.500 2.500 0 0 1-2.500 2.300h-7A2.500 2.500 0 0 1 6 20.200z"/>',
  widget:'<rect x="2" y="2" width="9" height="9" rx="2.500"/><rect x="13" y="2" width="9" height="9" rx="2.500"/><rect x="2" y="13" width="20" height="9" rx="2.500"/>',
  link:`<path d="M10 14a4.600 4.600 0 0 0 6.600 0l3-3a4.600 4.600 0 0 0-6.600-6.600l-1 1M14 10a4.600 4.600 0 0 0-6.600 0l-3 3a4.600 4.600 0 0 0 6.600 6.600l1-1" ${bold}/>`,
  heat:'<path d="M12 1a4 4 0 0 0-4 4v8.200a6 6 0 1 0 8 0V5a4 4 0 0 0-4-4z"/><circle cx="12" cy="17.500" r="2.800" fill="#17263d"/><rect x="11" y="6" width="2" height="11" rx="1" fill="#17263d"/>',
  wind:`<path d="M2 9h11.500a3 3 0 1 0-2.800-4M2 14.500h16a3 3 0 1 1-2.800 4" ${bold}/>`,
  drop:'<path d="M12 1.500S4.500 9.600 4.500 15a7.500 7.500 0 0 0 15 0C19.500 9.600 12 1.500 12 1.500z"/>',
  clouds:'<path d="M6.500 20a5.500 5.500 0 0 1-.8-10.900A7 7 0 0 1 19 10.200 5 5 0 0 1 18.500 20z"/>',
  sunrise:`<path d="M5 17a7 7 0 0 1 14 0z"/>${horizon}${arrow(true)}`,
  sunset:`<path d="M5 17a7 7 0 0 1 14 0z"/>${horizon}${arrow(false)}`,
  crescent:'<path d="M14 1.800A10.500 10.500 0 1 0 22.200 15 8.600 8.600 0 0 1 14 1.800z"/>',
  planet:'<circle cx="12" cy="12" r="6.500"/><path d="M4.600 14.200C2.400 16 1.300 17.700 1.900 18.700c1 1.700 6.400.200 12.100-3.100s9.300-7.300 8.300-9c-.6-1-2.700-1-5.500-.2" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/>',
  satellite:'<g transform="rotate(-45 12 12)"><rect x="8.500" y="6.500" width="7" height="11" rx="2"/><rect x="0" y="8" width="7" height="8" rx="1.200"/><rect x="17" y="8" width="7" height="8" rx="1.200"/></g>',
  book:'<path d="M2 5.500C5 3.500 8.500 3.500 11 5.500V20C8.500 18 5 18 2 20zM13 5.500C15.500 3.500 19 3.500 22 5.500V20C19 18 15.500 18 13 20z"/>',
  bookmark:'<path d="M7 2H17A2 2 0 0 1 19 4V21.300A.700.700 0 0 1 17.900 21.900L12 17.800 6.100 21.900A.700.700 0 0 1 5 21.300V4A2 2 0 0 1 7 2z"/>',
  send:'<path d="M3 3.300C2.700 2.500 3.500 1.700 4.300 2.100L21.700 10.900C22.600 11.400 22.600 12.600 21.700 13.100L4.300 21.900C3.500 22.300 2.700 21.500 3 20.700L5.600 13.600 14 12 5.600 10.400z"/>',
  download:'<path d="M11 3h2v10.2l3.6-3.6L18 11l-6 6-6-6 1.4-1.4L11 13.2z"/><path d="M4 19h16v2.5H4z"/>',
  check:'<path d="M9.300 19.500L2.800 13A2 2 0 0 1 5.600 10.200L9.300 13.900 18.400 4.800A2 2 0 0 1 21.200 7.600z"/>',
  chart:'<rect x="2" y="12" width="5" height="10" rx="1.800"/><rect x="9.500" y="7" width="5" height="15" rx="1.800"/><rect x="17" y="2" width="5" height="20" rx="1.800"/>',
  star:'<path d="M12 1.500l3 6.900 7.500.7-5.700 4.900 1.700 7.300L12 17.500l-6.500 3.800 1.700-7.300L1.500 9.100 9 8.400z"/>',
  clock:`<path fill-rule="evenodd" d="M12 1a11 11 0 1 0 0 22 11 11 0 0 0 0-22zm1.700 5.500a1.700 1.700 0 0 0-3.400 0V12c0 .5.200.900.5 1.200l3.500 3.500a1.700 1.700 0 0 0 2.400-2.400l-3-3z"/>`,
  weather:'<circle cx="16" cy="8" r="5.500"/><path d="M6 22a5 5 0 0 1-.7-9.900A6.500 6.500 0 0 1 17.700 13 4.500 4.500 0 0 1 17.500 22z" stroke="#132138" stroke-width="1.600"/>'
};
function icon(name) {
  const svg=document.createElementNS(SVG,"svg"), art=weatherArt[name];
  svg.setAttribute("viewBox",art?"0 0 64 64":"0 0 24 24");
  svg.setAttribute("class",art?"icon art":"icon");
  svg.setAttribute("fill","currentColor");
  svg.setAttribute("aria-hidden","true");
  svg.innerHTML=art || interfaceArt[name]; // Only the drawings above, never outside text.
  return svg;
}
/** The drawing for an Open-Meteo weather code. */
function weatherIcon(code,day=true) {
  if (code<=1) return day?"sun":"moon";
  if (code===2) return day?"partlySun":"partlyMoon";
  if (code===45 || code===48) return "fog";
  if ([56,57,66,67].includes(code)) return "sleet";
  if (code>=51 && code<=55) return "drizzle";
  if ((code>=61 && code<=65) || (code>=80 && code<=82)) return "rain";
  if ((code>=71 && code<=77) || code===85 || code===86) return "snow";
  if (code>=95) return "storm";
  return "cloud";
}
if (typeof document!=="undefined") for (const place of document.querySelectorAll("[data-icon]")) place.prepend(icon(place.dataset.icon));
