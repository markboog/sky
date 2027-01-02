/* OTA web updates for the hosted site. In the Android app the native
   updater (Update.java) does this instead, so skip when the bridge exists.
   The throttle stamp is only written after a successful fetch: stamping
   before the fetch (the old code) made reopening inside the window a
   silent no-op and let one failure consume the whole window. */
function skyUpdateDue(last,now,intervalMs){return !last||now-last>=intervalMs;}
function skyNewerBuild(remote,local){return Number(remote)>Number(local||0);}
if(typeof window!=='undefined'&&location.protocol==='https:'){
  const buildStamp='skyWebBuild' /* localStorage name, not a secret */,CHECK='skyWebChecked',HOUR=3600000;
  const say=words=>{const el=document.getElementById('status');if(el)el.textContent=words;};
  async function applyUpdate(build){
    localStorage.setItem(buildStamp,String(build));
    say('Updating to web build '+build+'…');
    if('serviceWorker' in navigator){const reg=await navigator.serviceWorker.getRegistration();if(reg)await reg.update();}
    location.reload();
  }
  async function checkSkyUpdate(force){
    try{
      const now=Date.now();
      if(!force&&!skyUpdateDue(Number(localStorage.getItem(CHECK)||0),now,HOUR))return;
      const res=await fetch('./version.json?t='+now,{cache:'no-store'});
      if(!res.ok)throw new Error('http '+res.status);
      const remote=await res.json();
      localStorage.setItem(CHECK,String(now));
      const local=Number(localStorage.getItem(buildStamp)||0);
      if(skyNewerBuild(remote.webBuild,local))return applyUpdate(remote.webBuild);
      if(force)say('Sky is up to date (web build '+(local||remote.webBuild)+').');
    }catch(e){ if(force)say('Update check failed: '+e.message); }
  }
  window.skyCheckForUpdates=checkSkyUpdate;
  if(!window.SkyAndroid){
    checkSkyUpdate(false);
    setInterval(()=>checkSkyUpdate(false),HOUR);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkSkyUpdate(false);});
  }
}
