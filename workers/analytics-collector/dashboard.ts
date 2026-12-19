import world from './world.json';
export const dashboard = String.raw`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Atlellan · Visitor activity</title>
<style>
*{box-sizing:border-box}body{background:#0b151b;color:#eff6f5;font:15px/1.45 system-ui;margin:0;--mint:#7be3c5;--dim:#a7bbc4;--line:#2c414b;font-variant-numeric:tabular-nums}
main{max-width:1100px;margin:auto;padding:0 24px 32px}header,.row,.heading{display:flex;align-items:center;justify-content:space-between;gap:12px}
header{border-bottom:1px solid var(--line);padding:20px 0}strong{font:30px Georgia}small,#status{color:var(--mint);font-size:12px;letter-spacing:.09em;text-transform:uppercase}
h1{font:36px Georgia;margin:0}h2{font-size:16px;margin:0}p,span,footer{color:var(--dim)}p{margin:5px 0 0}.heading{margin:26px 0;flex-wrap:wrap}
section,article,form{background:#13222b;border:1px solid var(--line);border-radius:14px;padding:20px}form{max-width:460px;margin:9vh auto}input,button{font:inherit;border-radius:7px;border:1px solid #45606c;background:#192e39;color:inherit;padding:10px 14px}input{display:block;width:100%;margin:16px 0;background:#0b151b}button{cursor:pointer}button:hover{border-color:var(--mint)}button:disabled{opacity:.55}button[type=submit]{background:var(--mint);color:#0b151b;font-weight:600}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}b{font-size:36px;display:block;font-weight:550}section{margin:14px 0}.bars{display:flex;align-items:end;gap:5px;height:148px;margin:16px 0 6px;background:repeating-linear-gradient(to top,var(--line) 0 1px,transparent 1px 25%)}
.bar{flex:1;min-width:0;background:var(--mint);border-radius:4px 4px 0 0;position:relative;min-height:2px}.bar:last-child{background:#ac9aff}.bar:is(:hover,:focus):after{content:attr(data-label);position:absolute;left:50%;transform:translateX(-50%);bottom:100%;background:#040b0f;color:white;padding:5px;white-space:nowrap;z-index:1}
.row{font-size:13px}.item{margin-top:16px}.track{margin-top:6px;background:#243943;border-radius:3px}.fill{height:5px;background:var(--mint);border-radius:3px}.grid article:nth-child(2) .fill{background:#ac9aff}.grid article:nth-child(3) .fill{background:#ff996d}
footer,#message{font-size:13px;margin-top:18px}#message{color:#ffbe92}#message:empty{display:none}#status.demo{color:#ffbe92}#buttons{display:flex;gap:8px}#buttons button{font-size:13px}
@media(max-width:700px){main{padding:0 12px 24px}.grid{gap:7px}.lists{grid-template-columns:1fr}article,section{padding:12px}b{font-size:24px}article span{font-size:12px}.bars{gap:3px}h1{font-size:30px}header small{font-size:10px}button{font-size:13px}}
nav,#dates:not([hidden]){display:flex;gap:7px;flex-wrap:wrap;align-items:center;margin-bottom:16px}
nav button,section button{padding:8px 13px;font-size:14px}
button[aria-pressed=true]{background:var(--mint);color:#0b151b;border-color:var(--mint)}
#dates input{width:auto;display:inline-block;color-scheme:dark;margin:0}
#comparison{margin:0 0 16px;font-size:14px}
#stats{grid-template-columns:repeat(4,minmax(0,1fr))}
#stats b{font-size:30px}#stats article{padding:15px}#stats span,.lists p{font-size:13px}
i,em{font-style:normal;color:var(--mint)}em{color:#baafff}
.geography{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:26px;align-items:center}
svg{display:block;width:100%}#world path:hover{stroke:white;stroke-width:2}
#plot{margin:14px 0 6px;touch-action:pan-y}#point{text-align:right}
.lists article{overflow-wrap:anywhere;min-width:0}.item .row div:last-child{flex-shrink:0}
@media(max-width:700px){#stats{grid-template-columns:repeat(2,minmax(0,1fr))}.geography{display:block}nav button,section button{font-size:12px;padding:7px 9px}#stats b{font-size:24px}#world{margin-top:10px}#point{font-size:11px}}
</style></head><body><main>
<header><strong>Atlellan</strong><small id="status">Private analytics</small></header>
<div id="message" role="status"></div>
<form id="login"><h1>Visitor activity</h1><p>www.markstruck.com · Google Analytics</p>
<input aria-label="Dashboard access key" type="password" id="key" placeholder="Dashboard access key" required autocomplete="off">
<button type="submit">View live data</button> <button type="button" id="demo">Preview sample data</button></form>
<div id="report" hidden>
<div class="heading"><div><h1>Visitor activity</h1><p id="subtitle">www.markstruck.com · Last 30 minutes</p></div>
<div id="buttons"><button id="refresh">Refresh</button><button id="exit">Lock</button></div></div>
<nav id="ranges" aria-label="Reporting period"></nav>
<div id="dates" hidden><label>From <input type="date" id="from"></label><label>Through <input type="date" id="to"></label><button id="apply">Apply</button><span>Up to 366 days</span></div>
<div id="history" hidden>
<p id="comparison"></p>
<div id="stats" class="grid"></div>
<section><div class="row"><h2 id="grain"></h2><div><button id="viewTrend">Views</button> <button id="userTrend">Visitors</button></div></div>
<div id="plot"></div><div class="row"><span id="first"></span><span id="last"></span></div>
<div class="row"><span><i>●</i> Selected &nbsp; <em>●</em> Previous</span><span id="point"></span></div></section>
<section><h2>Where visitors came from</h2><p>Unique visitors by country · approximate location</p>
<div class="geography"><div><svg id="world" viewBox="0 0 1080 445" aria-label="Visitors by country"></svg>
<div class="row"><span id="mapLabel">Hover or tap a country</span><span>Natural Earth</span></div></div><div id="ranking"></div></div></section>
<div class="grid lists"><article><h2>Traffic sources</h2><span>Source / medium · sessions</span><div id="sources"></div></article>
<article><h2>Most visited pages</h2><span>Path · page views</span><div id="pages"></div></article>
<article><h2>Devices</h2><span>Unique visitors</span><div id="hardware"></div></article>
<article><h2>Top cities</h2><span>Unique visitors · approximate</span><div id="cities"></div></article>
<article><h2>Top events</h2><span>Event count</span><div id="eventList"></div></article>
<article><h2>Reading the numbers</h2><p>GA4 counts visitors separately in each group. A visitor can use multiple devices or return after a first visit in the same period.</p><p>Engagement is time in focus per active user. Sources use the labels GA4 receives. X may appear as t.co.</p><p>Today can lag by hours. Map selections sharing a page path are grouped together.</p></article></div>
</div>
<div id="live">
<div class="grid"><article><span>Active users</span><b id="users"></b></article><article><span>Page views</span><b id="views"></b></article><article><span>Events</span><b id="events"></b></article></div>
<section><div class="row"><h2>Page views per minute</h2><span id="peak"></span></div><div id="chart" class="bars"></div><div class="row"><span>29 min ago</span><span>15 min ago</span><span>Current minute</span></div></section>
<div class="grid lists"><article><h2>Top locations</h2><span>Active users · approximate</span><div id="places"></div></article><article><h2>Devices</h2><span>Active users</span><div id="devices"></div></article><article><h2>Top events</h2><span>Event count</span><div id="actions"></div></article></div>
</div><footer id="stamp"></footer></div></main>
<script>
const $=id=>document.getElementById(id), fmt=n=>(n||0).toLocaleString('en-US');
let token='',pending=null;
function node(parent,tag,cl,text=''){const e=document.createElement(tag);e.className=cl;e.textContent=text;parent.append(e);return e}
function list(id,rows,label,metric){
 const box=$(id);box.replaceChildren();
 if(!rows.length)node(box,'p','','No activity reported');
 const max=Math.max(1,...rows.map(r=>r.metrics[metric]));
 for(const r of rows){
 const el=node(box,'div','item'),line=node(el,'div','row'),v=r.metrics[metric];
 node(line,'div','',label(r.dimensions)||'Unknown');node(line,'div','',fmt(v));
 node(node(el,'div','track'),'div','fill').style.width=100*v/max+'%';
 }}
const boundaries=${JSON.stringify(world).replace(/</g,'\\u003c')};
const ranges=['Live','Today','Yesterday','7 Days','30 Days','90 Days','Custom'];
let mode='Live',sampleMode=false,selected=null,metric='screenPageViews',lastLoad=0;
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const shift=(date,n)=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10);
function period(start,end){
 const days=(Date.parse(end)-Date.parse(start))/86400000+1;
 return {start,end,days,previousStart:shift(start,-days),previousEnd:shift(start,-1),partial:end===today()};
}
function choose(label){
 if(label==='Custom'){
  $('dates').hidden=false;$('from').max=$('to').max=today();
  if(!$('from').value){$('from').value=shift(today(),-6);$('to').value=today()}
  return;
 }
 $('dates').hidden=true;mode=label;load();
}
$('apply').onclick=()=>{
 const a=$('from').value,b=$('to').value;
 if(!a||!b||a>b||b>today()||a<'2016-09-01'||Date.parse(b)-Date.parse(a)>365*86400000){
  $('message').textContent='Choose 1–366 days ending no later than today, starting September 2016 or later.';return;
 }
 mode='Custom';selected=period(a,b);load();
};
for(const label of ranges)node($('ranges'),'button','',label).onclick=()=>choose(label);
function range(){
 if(mode==='Live')return null;
 if(mode==='Custom')return period(selected.start,selected.end);
 const end=shift(today(),mode==='Yesterday'?-1:0);
 return period(shift(end,1-(parseInt(mode)||1)),end)
}
function load(){
 pending?.abort();pending=null;$('refresh').disabled=false;
 for(const b of $('ranges').children)b.setAttribute('aria-pressed',String(mode===b.textContent));
 $('history').hidden=$('live').hidden=true;
 $('message').textContent='Loading activity…';
 $('stamp').textContent='';$('subtitle').textContent='www.markstruck.com · '+mode;
 if(sampleMode){if(mode==='Live')demoLive();else showHistory(example(range()))}
 else refresh();
}
function svg(parent,tag,attrs){
 const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
 for(const [key,val] of Object.entries(attrs))el.setAttribute(key,val);
 parent.append(el);return el
}
function drawTrend(d){
 const p=d.period,hour=p.days===1,n=hour?24:p.days;
 const values={current:Array(n).fill(0),previous:Array(n).fill(0)};
 const labels=(start,i)=>hour?String(i).padStart(2,'0')+':00':shift(start,i);
 for(const row of d.trend){
  const x=row.dimensions,k=x.dateRange;
  const start=k==='current'?p.start:p.previousStart;
  const i=hour?Number(x.hour):(Date.parse(x.date.replace(/^(....)(..)(..)$/,'$1-$2-$3'))-Date.parse(start))/86400000;
  if(values[k]&&i>=0&&i<n)values[k][i]=row.metrics[metric];
 }
 $('grain').textContent=hour?'Hourly traffic':'Daily traffic';
 $('viewTrend').setAttribute('aria-pressed',String(metric==='screenPageViews'));
 $('userTrend').setAttribute('aria-pressed',String(metric==='totalUsers'));
 $('viewTrend').onclick=()=>{metric='screenPageViews';drawTrend(d)};
 $('userTrend').onclick=()=>{metric='totalUsers';drawTrend(d)};
 const box=$('plot');box.replaceChildren();
 const w=Math.max(280,box.clientWidth),chart=svg(box,'svg',{viewBox:'0 0 '+w+' 185',tabindex:0,role:'img','aria-label':'Traffic comparison. Use arrow keys to explore.'});
 const hours=hour&&p.partial&&!sampleMode ? 1+Number(new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',hour:'2-digit',hourCycle:'h23'}).format(new Date(d.at))) : n;
 const max=Math.max(1,...values.current,...values.previous),X=i=>42+i*(w-50)/(n-1),Y=v=>171-154*v/max;
 for(const v of new Set([0,Math.round(max/2),max])){
  svg(chart,'line',{x1:42,y1:Y(v),x2:w-8,y2:Y(v),stroke:'#304650'});
  svg(chart,'text',{x:0,y:Y(v)+4,fill:'#acc2ce','font-size':11}).textContent=Intl.NumberFormat('en',{notation:'compact'}).format(v)
 }
 for(const k of ['previous','current']){
  const line=values[k].slice(0,k==='current'?hours:n).map((v,i)=>X(i)+','+Y(v)).join(' ');
  svg(chart,'polyline',{points:line,fill:'none',stroke:k==='current'?'#7be3c5':'#baafff','stroke-dasharray':k==='current'?'none':'5 4','stroke-width':2.5})
 }
 const cursor=svg(chart,'line',{y1:10,y2:175,stroke:'#d8edee',opacity:.55});
 let index=0;
 function inspect(i){
  index=Math.min(n-1,Math.max(0,i));cursor.setAttribute('x1',X(index));cursor.setAttribute('x2',X(index));
  $('point').textContent=labels(p.start,index)+' · '+(index>=hours?'—':fmt(values.current[index]))+' vs '+fmt(values.previous[index])
 }
 inspect(values.current.indexOf(Math.max(...values.current)));
 chart.onpointermove=chart.onclick=e=>inspect(Math.round(((e.clientX-chart.getBoundingClientRect().left)*w/chart.getBoundingClientRect().width-42)*(n-1)/(w-50)));
 chart.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();inspect(index+(e.key==='ArrowLeft'?-1:1))}};
 $('first').textContent=labels(p.start,0);$('last').textContent=labels(p.start,n-1)
}
function geography(rows){
 const world=$('world');world.replaceChildren();
 const counts=new Map(rows.map(r=>[r.dimensions.countryId,r.metrics.totalUsers]));
 const peak=Math.max(1,...counts.values());
 $('mapLabel').textContent='Hover or tap a country';
 for(const [code,name,path] of boundaries){
  const count=counts.get(code)||0;
  const shape=svg(world,'path',{d:path,fill:count?'hsl(164 65% '+(26+48*Math.sqrt(count/peak))+'%)':'#30444e',stroke:'#122129','stroke-width':0.7});
  const label=name+' · '+(count?fmt(count):'No reported visitors');
  svg(shape,'title',{}).textContent=label;
  shape.onpointerenter=shape.onclick=()=>{$('mapLabel').textContent=label};
 }
 list('ranking',rows.slice(0,6),x=>x.country,'totalUsers')
}
function showHistory(d){
 const p=d.period;
 $('login').hidden=$('live').hidden=true;$('report').hidden=$('history').hidden=false;
 $('message').textContent='';$('refresh').hidden=sampleMode;
 $('status').textContent=sampleMode?'Sample data':'GA4 · Historical';
 $('subtitle').textContent='www.markstruck.com · '+p.start+(p.days===1?'':' to '+p.end);
 $('comparison').textContent='Compared with '+p.previousStart+(p.days===1?'':' to '+p.previousEnd)+(p.partial?' · Includes today’s incomplete data':'');
 $('stats').replaceChildren();
 for(const [key,label] of Object.entries({totalUsers:'Unique visitors',returning:'Returning visitors',newUsers:'New visitors',engagement:'Avg. engagement',sessions:'Sessions',screenPageViews:'Page views',activeUsers:'Active users',eventCount:'Events'})){
  const el=node($('stats'),'article',''),v=d.total[key]||0,prev=d.previous[key]||0;
  const format=x=>key==='engagement'?Math.floor(Math.round(x)/60)+'m '+Math.round(x)%60+'s':fmt(x);
  node(el,'span','',label);node(el,'b','',format(v));
  const delta=prev?((v-prev)*100/prev):0;
  node(el,'span','',(!prev?(v?'New':'—'):(delta>0?'+':'')+delta.toFixed(1)+'%')+' · vs '+format(prev))
 }
 drawTrend(d);geography(d.countries);
 list('cities',d.places,x=>[x.city,x.country].join(', '),'totalUsers');
 list('hardware',d.devices,x=>x.deviceCategory,'totalUsers');
 list('eventList',d.events,x=>x.eventName,'eventCount');
 list('sources',d.sources,x=>x.sessionSourceMedium,'sessions');
 list('pages',d.pages,x=>x.pagePath,'screenPageViews');
 $('stamp').textContent=sampleMode?'Illustrative data only · No connection to Google Analytics.':'Fetched '+new Date(d.at).toLocaleString()+' · GA4 reporting time zone · Processing delays apply.'
}
function example(p){
 const n=p.days===1?24:p.days,trend=[];
 const rows=(key,pairs,m='totalUsers')=>pairs.map(([k,v])=>({dimensions:{[key]:k},metrics:{[m]:v}}));
 function series(dateRange,start){
  let views=0;
  for(let i=0;i<n;i++){
   const count=Math.round(4+Math.abs(Math.sin((i+Date.parse(start)/86400000)*.63))* (dateRange==='current'?16:12));
   views+=count;trend.push({dimensions:{dateRange,hour:String(i),date:shift(start,i).replaceAll('-','')},metrics:{screenPageViews:count,totalUsers:Math.round(count*.7)}})
  }
  return {screenPageViews:views,totalUsers:Math.round(views*.56),newUsers:Math.round(views*.41),returning:Math.round(views*.19),sessions:Math.round(views*.76),activeUsers:Math.round(views*.52),eventCount:views*3,engagement:dateRange==='current'?83:68}
 }
 const total=series('current',p.start),previous=series('previous',p.previousStart);
 const countries=rows('countryId',[['US',30],['CA',8],['GB',5],['DE',3],['AU',2]]);
 countries.forEach((r,i)=>r.dimensions.country=['United States','Canada','United Kingdom','Germany','Australia'][i]);
 return {period:p,total,previous,trend,countries,places:[{dimensions:{city:'Chicago',country:'United States'},metrics:{totalUsers:12}}],
 devices:rows('deviceCategory',[['Mobile',24],['Desktop',20],['Tablet',4]]),
 pages:rows('pagePath',[['/',total.screenPageViews]],'screenPageViews'),
 sources:rows('sessionSourceMedium',[['t.co / referral',15],['google / organic',11],['facebook.com / referral',8]],'sessions'),
 events:rows('eventName',[['page_view',total.screenPageViews],['session_start',total.sessions]],'eventCount')}
}
function render(d,sample){
 $('live').hidden=false;$('history').hidden=true;
 $('subtitle').textContent='www.markstruck.com · Last 30 minutes';
 $('login').hidden=true;$('report').hidden=false;$('message').textContent='';
 $('status').textContent=sample?'Sample data':'GA4 · Last 30 min';$('status').className=sample?'demo':'';
 $('refresh').hidden=sample;$('exit').textContent=sample?'Exit preview':'Lock';
 $('users').textContent=fmt(d.total.activeUsers);$('views').textContent=fmt(d.total.screenPageViews);$('events').textContent=fmt(d.total.eventCount);
 const counts=Array(30).fill(0);for(const r of d.minutes)counts[29-Number(r.dimensions.minutesAgo)]=r.metrics.screenPageViews;
 const peak=Math.max(...counts);$('peak').textContent='Peak · '+fmt(peak);$('chart').replaceChildren();
 counts.forEach((n,i)=>{const bar=node($('chart'),'div','bar');bar.style.height=n*100/(peak||1)+'%';
 bar.tabIndex=0;bar.dataset.label=(29-i)+'m · '+n;bar.setAttribute('aria-label',(29-i)+' minutes ago, '+n+' views')});
 list('places',d.places,x=>[x.city,x.country].filter(Boolean).join(', '),'activeUsers');
 list('devices',d.devices,x=>x.deviceCategory,'activeUsers');list('actions',d.events,x=>x.eventName,'eventCount');
 $('stamp').textContent=sample?'Illustrative data only · No connection to Google Analytics.':'Updated '+new Date(d.at).toLocaleTimeString('en-US',{timeZone:'America/Chicago'})+' Chicago time · Refreshes every minute while visible. The current minute is incomplete.';
}
function lock(){
 sampleMode=false;mode='Live';selected=null;$('dates').hidden=true;
 $('viewTrend').onclick=$('userTrend').onclick=null;
 for(const id of ['stats','plot','world','ranking','cities','sources','pages','hardware','eventList','chart','places','devices','actions','users','views','events','point','mapLabel','peak','stamp','comparison'])$(id).replaceChildren();
 token='';pending?.abort();pending=null;$('refresh').disabled=false;$('report').hidden=true;$('login').hidden=false;$('key').value='';$('message').textContent='';$('status').textContent='Private analytics';$('status').className='';}
async function refresh(){
 if(!token||pending)return;
 const c=pending=new AbortController();$('refresh').disabled=true;
 const timeout=setTimeout(()=>c.abort(),20000);
 try{
 const p=range();
 const url=p?'/history?start='+p.start+'&end='+p.end:'/realtime';
 const response=await fetch(url,{headers:{Authorization:'Bearer '+token},signal:c.signal,redirect:'error'});
 if(c!==pending)return;
 if(response.status===401){lock();$('message').textContent='Access key invalid or live access is not configured.';return}
 if(!response.ok)throw Error();
 const data=await response.json();if(c===pending){lastLoad=Date.now();if(p)showHistory(data);else render(data,false)}
 }catch{if(c===pending){$('message').textContent='Refresh failed. No new data received.';if($('report').hidden)token='';else $('status').textContent='Refresh failed'}}
 finally{clearTimeout(timeout);if(c===pending){pending=null;$('refresh').disabled=false}}
}
$('login').onsubmit=e=>{e.preventDefault();if(pending)return;token=$('key').value.trim();$('key').value='';load()};
$('refresh').onclick=refresh;$('exit').onclick=lock;
setInterval(()=>{if(!document.hidden && (mode==='Live'||Date.now()-lastLoad>=900000))refresh()},60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden && (mode==='Live'||Date.now()-lastLoad>=900000))refresh()});
window.addEventListener('pagehide',lock);
$('demo').onclick=()=>{lock();sampleMode=true;load()};
function demoLive(){
 const counts=[1,0,2,4,2,1,0,2,3,1,5,3,2,4,2,1,0,2,5,6,3,4,7,4,2,3,4,1,3,1];
 const views=counts.reduce((a,b)=>a+b,0);
 const rows=(key,pairs,metric='activeUsers')=>pairs.map(([k,v])=>({dimensions:{[key]:k},metrics:{[metric]:v}}));
 render({total:{activeUsers:24,screenPageViews:views,eventCount:views+56},
 minutes:rows('minutesAgo',counts.map((v,i)=>[29-i,v]),'screenPageViews'),
 places:rows('city',[['Chicago, US',10],['Austin, US',6],['New York, US',4],['Toronto, CA',3],['Other',1]]),
 devices:rows('deviceCategory',[['Mobile',14],['Desktop',9],['Tablet',1]]),
 events:rows('eventName',[['page_view',views],['session_start',24],['user_engagement',20],['first_visit',12]],'eventCount')},true)
};
</script></body></html>`;
