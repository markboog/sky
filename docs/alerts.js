// Opt-in automatic notifications for upcoming sky events, individually or all at once.
const alertCategories = [
  ["iss","ISS passes"],
  ["starlink","Starlink passes"],
  ["planets","Planets tonight"],
  ["events","Moon & sky events"],
  ["sun","Sunrise & sunset"],
  ["moon","Moonrise & moonset"]
];
let alertState = {
  config:{lead:10,on:{iss:false,starlink:false,planets:false,events:false,sun:false,moon:false}},
  allowed:true,
  denied:false,
  count:0
};

/** Short summary of which categories are active. */
function summarizeAlerts(state) {
  const on = state?.config?.on || {};
  const enabled = alertCategories.filter(([key])=>on[key]);
  if (!enabled.length) return "All off";
  if (enabled.length===alertCategories.length) return "All on · "+state.config.lead+" min";
  return enabled.length+" of "+alertCategories.length+" on · "+state.config.lead+" min";
}

function receiveAlerts(next) {
  if (!next || !next.config) return;
  alertState = next;
  renderAlerts();
}

function pushAlerts(config) {
  alertState = {...alertState,config};
  renderAlerts();
  if (native?.setAlerts) native.setAlerts(JSON.stringify(config));
}

function savePassAlerts(group, list) {
  if (!native?.savePasses) return;
  const payload = list.map(pass=>({
    start:pass.start,
    label:group+(group==="Starlink"?" · "+pass.count+" satellites":"")+" · "+pass.direction
  }));
  native.savePasses(group,JSON.stringify(payload));
}

function renderAlerts() {
  const box = el("alerts-body");
  if (!box) return;
  if (!native?.setAlerts) {
    box.replaceChildren(part("p","Automatic notifications work in the Android app. On the web, tap Remind me on any event to download a calendar reminder.","note"));
    return;
  }
  const on = alertState.config.on || {};
  const enabledCount = alertCategories.filter(([k])=>on[k]).length;
  const allOn = enabledCount===alertCategories.length;
  const statusLine = part("small","","alerts-status");
  if (alertState.denied || (enabledCount>0 && !alertState.allowed)) {
    statusLine.textContent = "Notifications are blocked. Allow them in Android settings for Sky & Weather.";
  } else if (!enabledCount) {
    statusLine.textContent = "All upcoming event notifications are off.";
  } else if (alertState.count>0 && alertState.nextTime) {
    statusLine.textContent = alertState.count+(alertState.count===1?" alert":" alerts")+" scheduled · Next: "+alertState.nextLabel+" ("+time(alertState.nextTime,true)+")";
  } else {
    statusLine.textContent = summarizeAlerts(alertState)+" · Waiting for upcoming events";
  }

  const master = alertSwitchRow("All upcoming events",allOn,checked=>{
    const nextOn = {};
    for (const [k] of alertCategories) nextOn[k] = checked;
    pushAlerts({lead:alertState.config.lead,on:nextOn});
  },enabledCount>0 && !allOn);
  master.classList.add("master");

  const leadWrap = part("label","","alert-lead");
  leadWrap.append(part("span","Notify me"));
  const leadSelect = part("select","");
  leadSelect.setAttribute("aria-label","Alert lead time");
  for (const [value,label] of [[0,"At the time"],[5,"5 minutes before"],[10,"10 minutes before"],[30,"30 minutes before"]]) {
    const opt = new Option(label,String(value));
    if (Number(alertState.config.lead)===value) opt.selected = true;
    leadSelect.append(opt);
  }
  leadSelect.onchange = ()=>pushAlerts({lead:Number(leadSelect.value),on:{...on}});
  leadWrap.append(leadSelect);

  const list = part("div","","alert-list");
  for (const [key,label] of alertCategories) {
    list.append(alertSwitchRow(label,!!on[key],checked=>{
      pushAlerts({lead:alertState.config.lead,on:{...on,[key]:checked}});
    },false));
  }
  const foot = part("small","ISS and Starlink passes update when you open Sky. Sun, moon, planet and sky alerts also refresh in the background.","note");
  box.replaceChildren(statusLine,master,leadWrap,list,foot);
}

function alertSwitchRow(label, checked, onChange, mixed) {
  const row = part("label","","alert-row");
  const textWrap = part("span",label);
  const input = document.createElement("input");
  input.type = "checkbox";
  input.role = "switch";
  input.checked = checked;
  input.indeterminate = !!mixed;
  input.className = "switch";
  input.setAttribute("aria-label",label);
  input.onchange = ()=>onChange(input.checked);
  row.append(textWrap,input);
  return row;
}
