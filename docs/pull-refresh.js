// Shared header + pull-to-refresh for every tab.
function pullShouldRefresh(startY,currentY,scrollY,threshold=70) {
  return scrollY<=0 && currentY-startY>=threshold;
}
function currentTab() {
  return document.querySelector("#tabs [aria-current]")?.dataset.show || localStorage.getItem("tab") || "today";
}
async function refreshCurrent() {
  const tab=currentTab(), indicator=el("pull-indicator");
  indicator.hidden=false; indicator.textContent="Refreshing…"; indicator.classList.add("spinning");
  try {
    if (tab==="markets") { marketsAt=0; await loadMarkets(); }
    else if (tab==="reading") await loadReading(true);
    else { if (tab==="today") { showGlance(); loadHistory(); } await refresh(); }
  } finally {
    indicator.classList.remove("spinning"); indicator.textContent="Updated";
    setTimeout(()=>{indicator.hidden=true;},700);
  }
}
let pullStartY=null;
document.addEventListener("touchstart",e=>{
  pullStartY=window.scrollY<=0 && !document.querySelector("dialog[open]") ? e.touches[0].clientY : null;
},{passive:true});
document.addEventListener("touchmove",e=>{
  if (pullStartY===null) return;
  const dy=e.touches[0].clientY-pullStartY, indicator=el("pull-indicator");
  if (dy>10 && window.scrollY<=0) {
    indicator.hidden=false;
    indicator.textContent=dy>=70 ? "Release to refresh" : "Pull to refresh";
    indicator.style.transform=`translate(-50%,${Math.min(dy/2,56)}px)`;
  }
},{passive:true});
document.addEventListener("touchend",e=>{
  if (pullStartY===null) return;
  const dy=e.changedTouches[0].clientY-pullStartY, indicator=el("pull-indicator");
  indicator.style.transform="";
  if (pullShouldRefresh(pullStartY,e.changedTouches[0].clientY,window.scrollY)) refreshCurrent();
  else indicator.hidden=true;
  pullStartY=null;
},{passive:true});
