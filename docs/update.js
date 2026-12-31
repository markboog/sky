/* OTA web updates for the hosted site. In the Android app the native
   updater (Update.java) does this instead, so skip when the bridge exists.
   The throttle stamp is only written after a successful fetch: stamping
   before the fetch (the old code) made reopening inside the window a
   silent no-op and let one failure consume the whole window. */
function skyUpdateDue(last,now,intervalMs){return !last||now-last>=intervalMs;}
function skyNewerBuild(remote,local){return Number(remote)>Number(local||0);}
if(typeof window!=='undefined'&&location.protocol==='https:'){
  const KEY='skyWebBuild',CHECK='skyWebChecked',HOUR=3600000;
  async function checkSkyUpdate(force){
    const status=document.getElementById('status');
    try{
      const now=Date.now();
      if(!force&&!skyUpdateDue(Number(localStorage.getItem(CHECK)||0),now,HOUR))return;
      const res=await fetch('./version.json?t='+now,{cache:'no-store'});
      if(!res.ok)throw new Error('http '+res.status);
      const remote=await res.json();
      localStorage.setItem(CHECK,String(now));
      const local=Number(localStorage.getItem(KEY)||0);
      if(skyNewerBuild(remote.webBuild,local)){
        localStorage.setItem(KEY,String(remote.webBuild));
        if(status)status.textContent='Updating to web build '+remote.webBuild+'…';
        if('serviceWorker' in navigator){const reg=await navigator.serviceWorker.getRegistration();if(reg)await reg.update();}
        location.reload();
      }else if(force&&status){
        status.textContent='Sky is up to date (web build '+(local||remote.webBuild)+').';
      }
    }catch(e){ if(force&&status)status.textContent='Update check failed: '+e.message; }
  }
  window.skyCheckForUpdates=checkSkyUpdate;
  if(!window.SkyAndroid){
    checkSkyUpdate(false);
    setInterval(()=>checkSkyUpdate(false),HOUR);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkSkyUpdate(false);});
  }
}
