/* OTA web updates for the hosted site. In the Android app the native
   updater (Update.java) does this instead, so skip when the bridge exists. */
function skyUpdateDue(last,now,intervalMs){return !last||now-last>=intervalMs;}
function skyNewerBuild(remote,local){return Number(remote)>Number(local||0);}
if(typeof window!=='undefined'&&!window.SkyAndroid&&location.protocol==='https:'){
  const KEY='skyWebBuild',CHECK='skyWebChecked',HOUR=3600000;
  async function checkSkyUpdate(){
    try{
      const now=Date.now();
      if(!skyUpdateDue(Number(localStorage.getItem(CHECK)||0),now,HOUR))return;
      localStorage.setItem(CHECK,String(now));
      const res=await fetch('./version.json',{cache:'no-store'});
      if(!res.ok)return;
      const remote=await res.json();
      const local=Number(localStorage.getItem(KEY)||0);
      if(skyNewerBuild(remote.webBuild,local)){
        localStorage.setItem(KEY,String(remote.webBuild));
        if(local&&!sessionStorage.getItem('skyReloaded')){
          sessionStorage.setItem('skyReloaded','1');
          if('serviceWorker' in navigator){const reg=await navigator.serviceWorker.getRegistration();if(reg)await reg.update();}
          location.reload();
        }
      }
    }catch(e){/* offline: keep the cached copy */}
  }
  checkSkyUpdate();
  setInterval(checkSkyUpdate,HOUR);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkSkyUpdate();});
}
