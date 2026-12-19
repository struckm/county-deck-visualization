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
</style></head><body><main>
<header><strong>Atlellan</strong><small id="status">Private analytics</small></header>
<div id="message" role="status"></div>
<form id="login"><h1>Visitor activity</h1><p>www.markstruck.com · Google Analytics</p>
<input aria-label="Dashboard access key" type="password" id="key" placeholder="Dashboard access key" required autocomplete="off">
<button type="submit">View live data</button> <button type="button" id="demo">Preview sample data</button></form>
<div id="report" hidden>
<div class="heading"><div><h1>Visitor activity</h1><p>www.markstruck.com · Last 30 minutes</p></div>
<div id="buttons"><button id="refresh">Refresh</button><button id="exit">Lock</button></div></div>
<div class="grid"><article><span>Active users</span><b id="users"></b></article><article><span>Page views</span><b id="views"></b></article><article><span>Events</span><b id="events"></b></article></div>
<section><div class="row"><h2>Page views per minute</h2><span id="peak"></span></div><div id="chart" class="bars"></div><div class="row"><span>29 min ago</span><span>15 min ago</span><span>Current minute</span></div></section>
<div class="grid lists"><article><h2>Top locations</h2><span>Active users · approximate</span><div id="places"></div></article><article><h2>Devices</h2><span>Active users</span><div id="devices"></div></article><article><h2>Top events</h2><span>Event count</span><div id="actions"></div></article></div>
<footer id="stamp"></footer></div></main>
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
function render(d,sample){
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
function lock(){token='';pending?.abort();pending=null;$('refresh').disabled=false;$('report').hidden=true;$('login').hidden=false;$('key').value='';$('message').textContent='';$('status').textContent='Private analytics';$('status').className='';}
async function refresh(){
 if(!token||pending)return;
 const c=pending=new AbortController();$('refresh').disabled=true;
 const timeout=setTimeout(()=>c.abort(),20000);
 try{
 const response=await fetch('/realtime',{headers:{Authorization:'Bearer '+token},signal:c.signal,redirect:'error'});
 if(c!==pending)return;
 if(response.status===401){lock();$('message').textContent='Access key invalid or live access is not configured.';return}
 if(!response.ok)throw Error();
 const data=await response.json();if(c===pending)render(data,false);
 }catch{if(c===pending){$('message').textContent='Refresh failed. No new data received.';if($('report').hidden)token='';else $('status').textContent='Last known data'}}
 finally{clearTimeout(timeout);if(c===pending){pending=null;$('refresh').disabled=false}}
}
$('login').onsubmit=e=>{e.preventDefault();if(pending)return;token=$('key').value.trim();$('key').value='';refresh()};
$('refresh').onclick=refresh;$('exit').onclick=lock;
setInterval(()=>{if(!document.hidden)refresh()},60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
window.addEventListener('pagehide',lock);
$('demo').onclick=()=>{
 lock();const counts=[1,0,2,4,2,1,0,2,3,1,5,3,2,4,2,1,0,2,5,6,3,4,7,4,2,3,4,1,3,1];
 const views=counts.reduce((a,b)=>a+b,0);
 const rows=(key,pairs,metric='activeUsers')=>pairs.map(([k,v])=>({dimensions:{[key]:k},metrics:{[metric]:v}}));
 render({total:{activeUsers:24,screenPageViews:views,eventCount:views+56},
 minutes:rows('minutesAgo',counts.map((v,i)=>[29-i,v]),'screenPageViews'),
 places:rows('city',[['Chicago, US',10],['Austin, US',6],['New York, US',4],['Toronto, CA',3],['Other',1]]),
 devices:rows('deviceCategory',[['Mobile',14],['Desktop',9],['Tablet',1]]),
 events:rows('eventName',[['page_view',views],['session_start',24],['user_engagement',20],['first_visit',12]],'eventCount')},true)
};
</script></body></html>`;
