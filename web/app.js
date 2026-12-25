const $=id=>document.getElementById(id), fmt=x=>x.toLocaleString('en-US'), pct=x=>(x>0?'+':'')+(100*x).toFixed(1)+'%', ns=x=>fmt(x)+' ns'
const names=['Clean build','Deep cancellation','Bid at depth','Wide ask','Large market buy','Market sell at depth','Cancel streak','Best bid','Ask streak','Deep queue','Large market sell']
const ops=['Add bid','Add ask','Cancel','Market buy','Market sell'],colors=['var(--accent)','var(--base)','var(--cyan)']
let r,rows,page=0
const icons={
 pulse:'M2 12h5l3-8 4 16 3-8h5',
 list:'M3 5h1m4 0h13M3 12h1m4 0h13M3 19h1m4 0h13',
 bars:'M4 20V10m6 10V4m6 16v-7m5 7H2',
 sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
 moon:'M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z',
 play:'M7 4v16l13-8Z',up:'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',
 down:'M12 3v13m-5-5 5 5 5-5M4 15v5h16v-5',
 shield:'M12 2 3 6v6q0 6 9 10 9-4 9-10V6Z M12 8v4m0 4v.1',
 pointer:'M4 3l6 18 3-8 8-3Z'
}
const icon=k=>'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[k]+'"/></svg>'
document.querySelectorAll('i[data-icon]').forEach(i=>i.innerHTML=icon(i.dataset.icon))
function theme(light){
 document.documentElement.classList.toggle('light',light)
 $('theme').innerHTML=icon(light?'moon':'sun')
 try{localStorage.setItem('lb-theme',light?'light':'dark')}catch{}
}
$('theme').onclick=()=>theme(!document.documentElement.classList.contains('light'))
try{theme(localStorage.getItem('lb-theme')==='light')}catch{}
const group=op=>op<2?0:op===2?1:2
let bounds=null,stat=0
function explore(kind=0,sort=0,range=null){
 bounds=range
 $('kind').selectedIndex=kind
 $('sort').selectedIndex=sort
 $('query').value=''
 page=0
 records()
 tab('messages')
}
$('range').onclick=()=>{bounds=null;page=0;records()}
function tab(id){
 for(const b of document.querySelectorAll('nav button')){
  $(b.dataset.tab).hidden=b.dataset.tab!==id
  b.classList.toggle('active',b.dataset.tab===id)
 }
 if(id==='overview') plot()
 window.scrollTo(0,0)
}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>tab(b.dataset.tab))
$('all').onclick=()=>explore()
function table(id,headers,items){
 $(id).innerHTML='<div class="scroll"><table><thead><tr>'+headers.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+items.map(a=>'<tr>'+a.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
}
function list(id,items){
 table(id,['Message','Operation','Order ID','Price','Quantity','Baseline','Candidate','Difference'],items.map(({i,m,a,b,d})=>[
 '#'+(i+1),'<span class="dot" style="--c:'+colors[group(m[0])]+'">'+ops[m[0]]+'</span>',m[1],m[0]<2?m[2]:'—',m[3]||'—',ns(a),ns(b),'<b class="'+(d>0?'red':'green')+'">'+(d>0?'+':'')+ns(d)+'</b>']))
}
function records(){
 $('range').hidden=!bounds
 if(bounds)$('range').textContent='#'+(bounds[0]+1)+'–'+bounds[1]+'  ×'
 let data=rows.filter(x=>(!bounds||(x.i>=bounds[0]&&x.i<bounds[1]))&&(!$('kind').selectedIndex||$('kind').selectedIndex===1+group(x.m[0]))&&String(x.m[1]).includes($('query').value))
 if($('sort').selectedIndex===1)data.sort((a,b)=>b.d-a.d)
 if($('sort').selectedIndex===2)data.sort((a,b)=>b.b-a.b)
 $('matches').textContent=fmt(data.length)+' messages'
 list('records',data.slice(page*15,page*15+15))
 $('page').textContent=data.length?'Page '+(page+1)+' of '+Math.ceil(data.length/15):'No matches'
 $('prev').disabled=!page
 $('next').disabled=(page+1)*15>=data.length
}
for(const id of ['kind','sort','query'])$(id).oninput=()=>{page=0;records()}
$('next').onclick=()=>{page++;records()}
$('prev').onclick=()=>{page--;records()}
function plot(){
 if(!r||$('overview').hidden)return
 const w=$('plot').clientWidth,h=$('plot').clientHeight,L=45,H=h-31,W=w-L-12
 if(W<=0)return
 const step=Math.ceil(r.n/Math.max(1,Math.min(160,Math.floor(W/5))))
 const series=r.trace.map(t=>{
  const values=[]
  for(let i=0;i<t.length;i+=step){
   const bin=t.slice(i,i+step).sort((x,y)=>x-y),mid=(bin.length-1)/2
   values.push([Math.round(bin.reduce((x,y)=>x+y,0)/bin.length),
     (bin[Math.floor(mid)]+bin[Math.ceil(mid)])/2,bin.at(-1)][stat])
  }
  return values
 })
 const peak=Math.max(4,...series.flat()),unit=10**(Math.floor(Math.log10(peak))-1)
 const max=Math.ceil(peak/(unit*4))*unit*4
 const last=series[0].length-1,x=i=>L+W*i/Math.max(last,1),y=v=>H-(H-14)*v/max
 const label=(x,y,t,anchor='middle')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" font-size="11" fill="var(--dim)">'+t+'</text>'
 let svg=''
 for(let i=0;i<=4;i++){
  const v=i*max/4
  svg+=label(L-9,y(v)+4,v>=1000?+(v/1000).toFixed(2)+'k':+v.toFixed(1),'end')+'<path stroke="var(--line)" stroke-dasharray="4 5" d="M'+L+' '+y(v)+'h'+W+'"/>'
 }
 const ticks=Math.min(w<500?4:8,last)
 for(let i=0;i<=ticks;i++){
  const k=Math.round(last*i/Math.max(1,ticks))
  svg+=label(x(k),H+20,k===last?r.n:k*step+1,k===last?'end':'middle')
 }
 for(const j of [1,0]){
  const color=j?'var(--accent)':'var(--base)',line=series[j].map((v,i)=>(i?'L':'M')+x(i)+' '+y(v)).join(' ')
  svg+='<defs><linearGradient id="g'+j+'" x2="0" y2="1"><stop stop-color="'+color+'" stop-opacity=".32"/><stop offset="1" stop-color="'+color+'" stop-opacity=".015"/></linearGradient></defs><path fill="url(#g'+j+')" d="'+line+' L'+x(last)+' '+H+' H'+L+'Z"/><path fill="none" stroke="'+color+'" stroke-linejoin="round" stroke-width="2" d="'+line+'"/><circle cx="'+x(last)+'" cy="'+y(series[j][last])+'" r="3" fill="'+color+'"/>'
 }
 $('plot').innerHTML='<svg role="img" aria-label="Latency by message, nanoseconds">'+svg+'<g id="cursor"></g></svg>'
 $('unit').textContent='ns · '+step+' msg / bin'
 $('extent').textContent='1 – '+fmt(r.n)
 const index=e=>Math.max(0,Math.min(last,Math.round((e.clientX-$('plot').getBoundingClientRect().left-L)/W*last)))
 $('plot').onclick=e=>{const i=index(e);explore(0,1,[i*step,Math.min((i+1)*step,r.n)])}
 $('tip').hidden=true
 $('plot').onpointermove=e=>{
  const i=index(e)
  $('cursor').innerHTML='<path stroke="var(--muted)" stroke-dasharray="3 3" d="M'+x(i)+' 8V'+H+'"/>'+series.map((s,j)=>'<circle cx="'+x(i)+'" cy="'+y(s[i])+'" r="4" stroke="var(--card)" stroke-width="2" fill="'+(j?'var(--accent)':'var(--base)')+'"/>').join('')
  $('tip').hidden=false
  $('tip').textContent='Messages '+(i*step+1)+'–'+Math.min((i+1)*step,r.n)+'\nBaseline    '+ns(series[0][i])+'\nCandidate   '+ns(series[1][i])
  $('tip').style.cssText='top:103px;left:'+Math.max(5,Math.min(x(i)+(x(i)>w/2?-185:32),w-172))+'px'
 }
 $('plot').onpointerleave=()=>{$('tip').hidden=true;$('cursor').innerHTML=''}
}
const options=[...$('aggregate').querySelectorAll('button')]
options.forEach((el,i)=>el.onclick=()=>{
 stat=i
 options.forEach(b=>b.classList.toggle('selected',b===el))
 plot()
})
window.onresize=plot
function spark(i){
 const series=r.runs.map(pair=>pair[1][i]),lo=Math.min(...series),span=Math.max(1,Math.max(...series)-lo)
 const line=series.map((v,k)=>(k?'L':'M')+(1+96*k/Math.max(1,series.length-1))+' '+(24-20*(v-lo)/span)).join(' ')
 return '<svg viewBox="0 0 100 28" preserveAspectRatio="none"><title>Candidate across batches (ns) '+series.join(', ')+'</title><path fill="none" stroke="var(--accent)" stroke-width="1.7" stroke-linejoin="round" d="'+line+'"/></svg>'
}
function render(data,mode){
 const valid=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0
 const pair=x=>Array.isArray(x)&&x.length===2&&x.every(a=>Array.isArray(a)&&a.length===3&&a.every(valid))
 if(typeof data.failed!=='boolean'||!Number.isInteger(data.n)||data.n<1||data.n>1e6||!Array.isArray(data.messages)||data.messages.length!==data.n||
 !data.messages.every(m=>Array.isArray(m)&&m.length===4&&m.every(valid)&&Number.isInteger(m[0])&&m[0]<5)||
 !Array.isArray(data.trace)||data.trace.length!==2||!data.trace.every(t=>Array.isArray(t)&&t.length===data.n&&t.every(valid))||
 !pair(data.summary)||!Array.isArray(data.runs)||!data.runs.length||data.runs.length>1000||!data.runs.every(pair)||!Number.isFinite(data.delta)||!valid(data.threshold)||!valid(data.wins)||!Array.isArray(data.labels)||!Array.isArray(data.calibration))throw Error('Invalid report')
 r=data
 $('example').value=mode==='Saved run'?(r.fault?'demo':'clean'):'custom'
 $('mode').textContent=mode
 $('context').textContent=r.fault?'Synthetic slowdown':'Order book'
 $('title').textContent=r.fault?r.name:mode==='Saved run'?'Clean rerun':'Version comparison'
 $('status').textContent=r.failed?'Regression detected':'Check passed'
 $('status').className=r.failed?'fail':''
 $('meta').textContent=(r.fault||mode==='Saved run'?'C++20 order book':r.labels.map(x=>String(x).slice(0,12)).join(' → '))+'  ·  Seed '+(r.seed??(mode==='Saved run'?'42':'from file'))+'  ·  CPU '+r.cpu+'  ·  '+fmt(r.n)+' messages'
 if(r.source&&r.source!=='Generated'){
  $('context').textContent=r.reconstructed?'Reconstructed depth':'Order events'
  $('title').textContent=r.source+' replay'
  $('meta').textContent=r.labels.map(x=>String(x).slice(0,12)).join(' → ')+' · CPU '+r.cpu+' · '+fmt(r.n)+' events'
 }
 const [a,b]=r.summary
 $('verdict').classList.toggle('fail',r.failed)
 $('delta').textContent=pct(r.delta)
 $('threshold').textContent='Paired p99 change  ·  Limit '+pct(r.threshold)
 $('batches').innerHTML=r.runs.map(([old,next],i)=>{
  const d=next[1]/Math.max(old[1],1)-1
  return '<span class="'+(d>r.threshold?'over':'')+'" title="Batch '+(i+1)+' · '+pct(d)+'"></span>'
 }).join('')
 $('wins').textContent=r.wins+' of '+r.runs.length+' batches exceeded the limit'
 $('metrics').innerHTML=['Median','Tail latency','Extreme tail'].map((t,i)=>{
  const d=b[i]-a[i]
  return '<section class="panel metric"><div class="metricHead"><span><strong>'+['P50','P99','P99.9'][i]+'</strong>'+t+'</span>'+spark(i)+'</div><div class="metricValue">'+fmt(b[i])+' <small>ns</small></div><div class="metricBottom"><span>Base '+ns(a[i])+'</span><b class="'+(d>0?'red':'green')+'">'+(d>0?'+':'')+ns(d)+'</b></div></section>'
 }).join('')
 rows=r.messages.map((m,i)=>({m,i,a:r.trace[0][i],b:r.trace[1][i],d:r.trace[1][i]-r.trace[0][i]}))
 const categories=['Add','Cancel','Market']
 const groups=categories.map((_,i)=>rows.filter(x=>group(x.m[0])===i))
 const slow=rows.filter(x=>x.d>0).sort((a,b)=>b.d-a.d)
 const worst=slow.slice(0,10)
 const counts=groups.map((_,i)=>worst.filter(x=>group(x.m[0])===i).length)
 analyzeReport(r,counts)
 const focus=counts.indexOf(Math.max(...counts))
 const description=['limit orders','cancellations','market orders'][focus]
 $('insight').textContent=worst.length?
  counts[focus]+' of the '+worst.length+' largest delays involve '+description+'. Message #'+(worst[0].i+1)+' added '+ns(worst[0].d)+'.':
  'No message showed an increase in repeatable latency.'
 if(mode==='Saved run'&&!r.fault)$('insight').textContent='Same 1,024 messages, artificial delay removed. Only one batch exceeded the limit. Eight are required to fail.'
 $('inspect').textContent=worst.length?'Inspect '+description+'  →':'Explore messages  →'
 $('inspect').onclick=()=>explore(worst.length?focus+1:0,1)
 $('count').textContent=fmt(r.n)+' messages'
 $('mix').innerHTML=groups.map((items,i)=>{
  const n=items.length,f=100*n/r.n
  return '<button style="--c:'+colors[i]+'"><div class="flow"><span class="dot">'+categories[i]+'</span><b>'+fmt(n)+'</b><small>'+f.toFixed(1)+'%</small></div><div class="track"><div style="width:'+f+'%"></div></div></button>'
 }).join('')
 $('mix').querySelectorAll('button').forEach((el,i)=>el.onclick=()=>explore(i+1))
 table('top',['Message','Operation','Baseline','Candidate','Change'],slow.slice(0,5).map(x=>[
  '#'+(x.i+1),'<span class="dot" style="--c:'+colors[group(x.m[0])]+'">'+ops[x.m[0]]+'</span>',ns(x.a),ns(x.b),'<b class="red">+'+ns(x.d)+'</b>']))
 if(!slow.length)$('top').textContent='No positive latency changes.'
 $('evidence').textContent='P99 is the time within which 99% of messages finish. Each batch uses the median time per message across seven alternating replays. At least 80% of batches must exceed the calibrated p99 threshold. '+r.calibration.length+' control bursts used. '+(r.small?'Reduced to '+r.small+' messages. ':'')+'Matching result digest · '+r.digest+' · '+r.labels.join(' → ')
 table('pairs',['Batch','Base p50','New p50','Base p99','New p99','Base p99.9','New p99.9'],r.runs.map(([a,b],i)=>[i+1,...a.flatMap((v,k)=>[ns(v),ns(b[k])])]))
 $('perf').textContent=JSON.stringify(r.counters||'Hardware counters not recorded',null,2)
 bounds=null;page=0;$('sort').selectedIndex=0;$('query').value='';$('kind').selectedIndex=0;records();tab('overview')
}
$('timedCSV').onclick=()=>{
 const body=rows.map(({m,a,b})=>[eventNames[m[0]],m[1],m[2],m[3],a,b].join(',')).join('\n')
 downloadBytes('op,id,price,qty,baseline_ns,candidate_ns\n'+body+'\n','measured-events.csv')
}
$('export').onclick=()=>saveBurst(r.messages,'burst-'+r.digest)
$('import').onclick=()=>$('file').click()
$('file').onchange=async e=>{
 try{render(JSON.parse(await e.target.files[0].text()),'Imported report')}catch{alert('Choose a LatencyBreaker report.json file.')}
 e.target.value=''
}
names.forEach((x,i)=>$('fault').add(new Option(x,i)))
$('new').onclick=()=>{$('feedback').textContent='';document.querySelector('dialog').showModal()}
$('close').onclick=()=>document.querySelector('dialog').close()
$('setup').onsubmit=async e=>{
 e.preventDefault();$('run').disabled=true;$('feedback').textContent='Calibrating controls and replaying both builds…'
 try{
  const response=await fetch('/run',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({fault:$('fault').value,size:$('size').value,seed:$('seed').value})})
  if(!response.ok)throw Error()
  render(await response.json(),'Local run');document.querySelector('dialog').close()
 }catch{$('feedback').textContent='Run failed. Open http://127.0.0.1:8042 through python3 serve.py.'}
 finally{$('run').disabled=false}
}
async function load(name){return (await fetch(name+'.json')).json()}
$('example').onchange=async()=>{
 const name=$('example').value
 if(name==='custom')return
 try{
  const data=await load(name)
  if($('example').value===name)render(data,'Saved run')
 }catch{alert('Could not load this recording.')}
}

load('benchmark').then(b=>{
 const score=k=>b.rows.filter(x=>x[k].hit).length+'/10'
 $('score').textContent='Mutation '+score('mutation')+'　 ·　 Random '+score('random')
 $('method').textContent='Recorded synthetic test · '+b.seconds+' seconds per strategy per fault, seed '+b.seed+'. Cells show the number of attempts and the confirmed p99 change. A tie gives no evidence of a search advantage.'
 const cell=x=>x.hit?x.count+' attempts · '+pct(x.delta):'Missed'
 table('results',['Fault','Trigger','Mutation','Random','Reduced size (mutation)'],b.rows.map(x=>[x.fault,names[x.fault],cell(x.mutation),cell(x.random),x.mutation.shrunk??'—']))
})
load('controls').then(c=>$('control').textContent=c.alarms+' alarms in '+c.trials+' held-out trials at a '+pct(c.threshold)+' threshold. This small sample does not establish a production false alarm rate.')
