// A broad look at the world's markets. Prices come from Yahoo Finance and can be delayed.
const NY="America/New_York";
const markets=[
  ["Americas",[
    ["^GSPC","S&P 500","New York",NY,"500 of the largest US companies. The usual measure of \"the market\"."],
    ["^IXIC","Nasdaq Composite","New York",NY,"Nearly every stock on the Nasdaq exchange, with a heavy share of technology."],
    ["^DJI","Dow Jones","New York",NY,"30 large US companies. A higher-priced share counts for more, whatever the company's size."],
    ["^RUT","Russell 2000","New York",NY,"About 2,000 smaller US companies, often read as a sign of how the home economy is doing."],
    ["^GSPTSE","TSX Composite","Toronto","America/Toronto","Canada's main index, with many banks, energy and mining companies."],
    ["^BVSP","Bovespa","São Paulo","America/Sao_Paulo","Brazil's main index."],
    ["^MXX","IPC","Mexico City","America/Mexico_City","Mexico's main index."]]],
  ["Europe",[
    ["^FTSE","FTSE 100","London","Europe/London","The 100 largest companies listed in London. Most of their sales are outside Britain."],
    ["^GDAXI","DAX","Frankfurt","Europe/Berlin","40 large German companies. It includes dividends, unlike most indexes."],
    ["^FCHI","CAC 40","Paris","Europe/Paris","40 large French companies, including several luxury brands."],
    ["^STOXX50E","Euro Stoxx 50","Euro area","Europe/Berlin","50 of the largest companies in countries that use the euro."],
    ["^SSMI","SMI","Zurich","Europe/Zurich","Switzerland's largest companies, led by food and medicine."],
    ["^IBEX","IBEX 35","Madrid","Europe/Madrid","Spain's 35 most traded companies."]]],
  ["Asia and Pacific",[
    ["^N225","Nikkei 225","Tokyo","Asia/Tokyo","225 large Japanese companies, weighted by share price."],
    ["^HSI","Hang Seng","Hong Kong","Asia/Hong_Kong","Large companies listed in Hong Kong, many from mainland China."],
    ["000001.SS","Shanghai Composite","Shanghai","Asia/Shanghai","Every stock on the Shanghai exchange."],
    ["^KS11","KOSPI","Seoul","Asia/Seoul","South Korea's main index, where Samsung has a large share."],
    ["^TWII","TAIEX","Taipei","Asia/Taipei","Taiwan's main index, dominated by the chip maker TSMC."],
    ["^BSESN","Sensex","Mumbai","Asia/Kolkata","30 large Indian companies."],
    ["^STI","Straits Times","Singapore","Asia/Singapore","30 large companies listed in Singapore."],
    ["^AXJO","ASX 200","Sydney","Australia/Sydney","Australia's 200 largest companies, with many banks and miners."]]],
  ["Middle East and Africa",[
    ["^TA125.TA","TA-125","Tel Aviv","Asia/Jerusalem","Israel's 125 largest listed companies."],
    ["^TASI.SR","Tadawul","Riyadh","Asia/Riyadh","Saudi Arabia's main index. It trades Sunday to Thursday."],
    ["^J203.JO","All Share","Johannesburg","Africa/Johannesburg","South Africa's main index."]]],
  ["Oil, metals and gas",[
    ["CL=F","Crude oil (US)","Per barrel",NY,"West Texas Intermediate, the US oil price."],
    ["BZ=F","Crude oil (Brent)","Per barrel",NY,"The oil price most of the world uses."],
    ["NG=F","Natural gas","Per million BTU",NY,"The main US natural gas price. It often rises in cold weather."],
    ["GC=F","Gold","Per ounce",NY,"Often bought when people are nervous about other investments."],
    ["SI=F","Silver","Per ounce",NY,"Used both as an investment and in industry, such as solar panels."]]],
  ["Crypto",[
    ["BTC-USD","Bitcoin","Always open",NY,"The first and largest cryptocurrency. It trades all day, every day."],
    ["ETH-USD","Ethereum","Always open",NY,"The second-largest cryptocurrency."]]],
  ["Big companies",[
    ["NVDA","Nvidia","Chips",NY,"Makes the chips behind most AI systems."],
    ["SPCX","SpaceX","Rockets, Starlink",NY,"Launches rockets and runs Starlink. Its shares began trading in June 2026."],
    ["AAPL","Apple","Phones, services",NY,"Makes the iPhone."],["MSFT","Microsoft","Software, cloud",NY,"Makes Windows and Office, and runs the Azure cloud."],
    ["GOOGL","Alphabet","Search, ads",NY,"Owns Google and YouTube."],["AMZN","Amazon","Retail, cloud",NY,"Runs the store and the largest cloud computing business."],
    ["META","Meta","Social media",NY,"Owns Facebook, Instagram and WhatsApp."],["TSLA","Tesla","Cars, energy",NY,"Makes electric cars and batteries."],["BRK-B","Berkshire Hathaway","Holding company",NY,"Owns insurers, a railroad and large stakes in other companies."]]],
  ["Mood and money",[
    ["^VIX","Volatility index","US",NY,"How bumpy traders expect the next month to be. Higher means more worry."],
    ["^TNX","10-year Treasury","US interest rate, %",NY,"What the US government pays to borrow for 10 years. Mortgage rates tend to follow it."],
    ["DX-Y.NYB","US dollar index","Against six currencies",NY,"Whether the dollar is getting stronger or weaker."],
    ["EURUSD=X","Euro","In US dollars",NY,"How many dollars one euro buys."]]]
];
const stockMarkets=4, quotes=new Map();
let marketsAt=0, marketsBusy=false;
const inZone=(ms,zoneName)=>new Date(ms).toLocaleTimeString("en-US",{timeZone:zoneName,hour:"numeric",minute:"2-digit"});
const mine=Intl.DateTimeFormat().resolvedOptions().timeZone;
function readQuote(raw) {
  const points=(raw.close || []).filter(v=>v!=null), last=points.at(-1), before=raw.previousClose ?? raw.chartPreviousClose;
  if (!last || !before) return null;
  return {last,before,change:(last-before)/before*100,points,start:raw.start*1000,end:raw.end*1000,at:raw.timestamp.at(-1)*1000};
}
function spark(points, up) {
  const low=Math.min(...points), high=Math.max(...points), step=72/Math.max(1,points.length-1);
  const path=points.map((v,i)=>(i*step).toFixed(1)+" "+(26-(v-low)/((high-low)||1)*22).toFixed(1)).join("L");
  const svg=document.createElementNS(SVG,"svg");
  svg.setAttribute("viewBox","0 0 72 30");
  svg.setAttribute("class","spark "+(up?"up":"down"));
  svg.setAttribute("aria-hidden","true");
  svg.innerHTML=`<path class="fill" d="M0 30L${path}L72 30z"/><path d="M${path}"/>`;
  return svg;
}
const price=v=>v.toLocaleString("en-US",{minimumFractionDigits:v<10?3:v<10000?2:0,maximumFractionDigits:v<10?3:v<10000?2:0});
function changePill(change) {
  const flat=Math.abs(change)<.005, pill=part("span",(flat?"":change>0?"▲ ":"▼ ")+Math.abs(change).toFixed(2)+"%","pill "+(flat?"":change>0?"up":"down"));
  pill.setAttribute("aria-label",flat ? "unchanged" : (change>0?"up ":"down ")+Math.abs(change).toFixed(2)+" percent");
  return pill;
}
function showMarkets() {
  const now=Date.now(), list=el("market-list"), open=new Set([...list.querySelectorAll('[aria-expanded="true"]')].map(r=>r.dataset.symbol));
  const world=markets.slice(0,stockMarkets).flatMap(([,items])=>items).map(([symbol])=>quotes.get(symbol)).filter(Boolean);
  const up=world.filter(q=>q.change>0).length, down=world.filter(q=>q.change<0).length;
  text("market-mood",world.length ? up+" up · "+down+" down" : "");
  el("market-balance").hidden=!world.length;
  el("market-balance").firstElementChild.style.width=(up/((up+down)||1)*100)+"%";
  text("market-note",marketsAt ? "Each market's latest session, compared with its previous close. As of "+inZone(marketsAt,mine)+"." : "");
  list.replaceChildren(...markets.map(([title,items],group)=>{
    const card=part("section",""), got=items.map(([symbol])=>quotes.get(symbol)).filter(Boolean), head=part("h2",title);
    if (group<stockMarkets && got.length) head.append(changePill(got.reduce((sum,q)=>sum+q.change,0)/got.length));
    card.append(head);
    for (const [symbol,name,place,zoneName,about] of items) {
      const q=quotes.get(symbol), row=part("div","","market"), words=part("div",""), numbers=part("div","","numbers"), trading=q && group<stockMarkets && now>=q.start && now<q.end;
      words.append(part("b",name));
      const sub=part("small",place+(group<stockMarkets ? " · "+inZone(now,zoneName) : ""));
      if (group<stockMarkets && q) sub.append(part("span",trading?"Open":"Closed","session"+(trading?" on":"")));
      words.append(sub);
      row.append(words);
      if (q) { row.append(spark(q.points,q.change>=0)); numbers.append(part("b",price(q.last)),changePill(q.change)); }
      else numbers.append(part("small",marketsBusy ? "Loading…" : "Unavailable"));
      row.append(numbers);
      row.dataset.symbol=symbol;
      card.append(row);
      expandable(row,panel=>{
        if (q) panel.append(grid([["Previous close",price(q.before)],["Session range",price(Math.min(...q.points))+" to "+price(Math.max(...q.points))],
          group<stockMarkets ? ["Hours there",inZone(q.start,zoneName)+" to "+inZone(q.end,zoneName)] : ["Last price",inZone(q.at,mine)],
          group<stockMarkets ? ["Hours for you",inZone(q.start,mine)+" to "+inZone(q.end,mine)] : [],group<stockMarkets ? ["Session date",new Date(q.start).toLocaleDateString("en-US",{timeZone:zoneName,weekday:"long",month:"short",day:"numeric"})] : []]));
        panel.append(factLine(about));
      });
      if (open.has(symbol)) row.click();
    }
    return card;
  }));
  if (typeof applyCollapsible==="function") applyCollapsible(list);
}
async function loadMarkets() {
  if (!native) { text("market-note","Live prices only work in the Android app, because the price service does not allow websites to read it."); return; }
  if (marketsBusy || Date.now()-marketsAt<60000) return showMarkets();
  marketsBusy=true;
  showMarkets();
  const symbols=markets.flatMap(([,items])=>items.map(([symbol])=>symbol)), groups=[];
  while (symbols.length) groups.push(symbols.splice(0,15));
  const results=await Promise.allSettled(groups.map(group=>request("https://query1.finance.yahoo.com/v8/finance/spark?range=1d&interval=15m&symbols="+encodeURIComponent(group.join(",")))));
  marketsBusy=false;
  for (const r of results) if (r.status==="fulfilled") for (const [symbol,raw] of Object.entries(r.value)) {
    const q=raw && readQuote(raw);
    if (q) quotes.set(symbol,q);
  }
  if (results.some(r=>r.status==="fulfilled")) marketsAt=Date.now();
  showMarkets();
  if (results.some(r=>r.status!=="fulfilled")) text("market-note",(marketsAt ? "Some prices could not be updated. Last update "+inZone(marketsAt,mine) : "Prices need an internet connection")+".");
}
setInterval(()=>{ if (!document.hidden && !el("market-page").hidden) loadMarkets(); },120000);
