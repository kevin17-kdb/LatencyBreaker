const $=id=>document.getElementById(id), fmt=x=>x.toLocaleString('en-US'), pct=x=>(x>0?'+':'')+(100*x).toFixed(1)+'%', ns=x=>fmt(x)+' ns'
const names=['Clean build','Deep cancellation','Bid at depth','Wide ask','Large market buy','Market sell at depth','Cancel streak','Best bid','Ask streak','Deep queue','Large market sell']
const ops=['Add bid','Add ask','Cancel','Match buy','Match sell'],colors=['#7254f5','#14af9e','#ffb04a']
let r,rows,page=0
function tab(id){
 for(const b of document.querySelectorAll('nav button')){
  $(b.dataset.tab).hidden=b.dataset.tab!==id
  b.classList.toggle('active',b.dataset.tab===id)
 }
 if(id==='overview') plot()
 window.scrollTo(0,0)
}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>tab(b.dataset.tab))
$('all').onclick=()=>tab('messages')
function table(id,headers,items){
 $(id).innerHTML='<div class="scroll"><table><thead><tr>'+headers.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+items.map(a=>'<tr>'+a.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
}
function list(id,items){
 table(id,['Message','Operation','Order ID','Price','Quantity','Baseline','Candidate','Difference'],items.map(({i,m,a,b,d})=>[
 '#'+(i+1),'<span class="dot" style="--c:'+colors[Math.floor(m[0]/2)]+'">'+ops[m[0]]+'</span>',m[1],m[0]<2?m[2]:'—',m[3]||'—',ns(a),ns(b),'<b class="'+(d>0?'red':'green')+'">'+(d>0?'+':'')+ns(d)+'</b>']))
}
function records(){
 let data=rows.filter(x=>(!$('kind').selectedIndex||$('kind').selectedIndex===1+Math.floor(x.m[0]/2))&&String(x.m[1]).includes($('query').value))
 if($('sort').selectedIndex===1)data.sort((a,b)=>b.d-a.d)
 if($('sort').selectedIndex===2)data.sort((a,b)=>b.b-a.b)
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
 let w=$('plot').clientWidth,h=$('plot').clientHeight,L=44,H=h-30,W=w-L-15
 let step=Math.ceil(r.n/Math.max(1,Math.min(112,Math.floor(W/4))))
 let series=r.trace.map(t=>{
  let a=[]
  for(let i=0;i<t.length;i+=step){
   let b=t.slice(i,i+step).sort((x,y)=>x-y)
   a.push([b.at(-1),b[Math.floor(b.length/2)],Math.round(b.reduce((x,y)=>x+y)/b.length)][$('aggregate').selectedIndex])
  }
  return a
 })
 let max=Math.max(4,...series.flat()),unit=Math.pow(10,Math.floor(Math.log10(max))-1)
 max=Math.ceil(max/(unit*4))*unit*4
 let last=series[0].length-1,x=i=>L+W*i/Math.max(last,1),y=v=>H-(H-12)*v/max
 let svg='',label=(x,y,t,anchor='middle')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" font-size="11" fill="#737e94">'+t+'</text>'
 for(let i=0;i<=4;i++){
  let v=i*max/4
  svg+=label(L-8,y(v)+4,v>=1000?+(v/1000).toFixed(2)+'k':v,'end')+'<path stroke="#e5e8f0" stroke-dasharray="4 4" d="M'+L+' '+y(v)+'h'+W+'"/>'
  if(last||!i)svg+=label(x(last*i/4),H+21,Math.round(1+(r.n-1)*i/4))
 }
 for(let j of [1,0]){
  let color=j?colors[0]:colors[1],line=series[j].map((v,i)=>(i?'L':'M')+x(i)+' '+y(v)).join(' ')
  svg+='<defs><linearGradient id="g'+j+'" x2="0" y2="1"><stop stop-color="'+color+'" stop-opacity=".22"/><stop offset="1" stop-color="'+color+'" stop-opacity=".015"/></linearGradient></defs><path fill="url(#g'+j+')" d="'+line+' L'+x(last)+' '+H+' H'+L+'Z"/><path fill="none" stroke="'+color+'" stroke-linejoin="round" stroke-width="2" d="'+line+'"/>'
  if(!last)svg+='<circle cx="'+L+'" cy="'+y(series[j][0])+'" r="4" fill="'+color+'"/>'
 }
 $('plot').innerHTML='<svg role="img" aria-label="Baseline and candidate latency by message">'+svg+'<path id="cursor" stroke="#828ba3" stroke-dasharray="3 3"/></svg>'
 $('unit').textContent='ns · '+step+' messages per bin'
 $('plot').onpointermove=e=>{
  let i=Math.max(0,Math.min(last,Math.round((e.clientX-$('plot').getBoundingClientRect().left-L)/W*last)))
  $('cursor').setAttribute('d','M'+x(i)+' 8V'+H)
  $('tip').hidden=false
  $('tip').textContent='Messages '+(i*step+1)+'–'+Math.min((i+1)*step,r.n)+'\nBaseline     '+ns(series[0][i])+'\nCandidate  '+ns(series[1][i])
  $('tip').style.cssText='top:100px;left:'+Math.max(4,Math.min(x(i)+26,w-158))+'px'
 }
 $('plot').onpointerleave=()=>{$('tip').hidden=true;$('cursor').removeAttribute('d')}
}
$('aggregate').onchange=plot
window.onresize=plot
function render(data,mode){
 const valid=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0
 const pair=x=>Array.isArray(x)&&x.length===2&&x.every(a=>Array.isArray(a)&&a.length===3&&a.every(valid))
 if(!Number.isInteger(data.n)||data.n<1||data.n>1e6||!Array.isArray(data.messages)||data.messages.length!==data.n||
 !data.messages.every(m=>Array.isArray(m)&&m.length===4&&m.every(valid)&&Number.isInteger(m[0])&&m[0]<5)||
 !Array.isArray(data.trace)||data.trace.length!==2||!data.trace.every(t=>Array.isArray(t)&&t.length===data.n&&t.every(valid))||
 !pair(data.summary)||!Array.isArray(data.runs)||!data.runs.every(pair)||!Number.isFinite(data.delta)||!valid(data.threshold)||!valid(data.wins)||!Array.isArray(data.labels)||!Array.isArray(data.calibration))throw Error('Invalid report')
 r=data
 $('mode').textContent=mode
 $('context').textContent='Order book  /  '+(r.fault?'Synthetic · '+r.name:'Version comparison')
 $('status').textContent=r.failed?'↗  Regression detected':'✓  Passed'
 $('status').className=r.failed?'fail':''
 $('meta').textContent=r.labels.map(x=>String(x).slice(0,12)).join(' → ')+'　 /　 Seed '+(r.seed??'from file')+'　 /　 CPU '+r.cpu+'　 /　 '+fmt(r.n)+' messages'
 let [a,b]=r.summary
 $('metrics').innerHTML=['Repeatable p50','Repeatable p99','Repeatable p99.9','Paired p99 change'].map((t,i)=>'<div class="metric"><span>'+t+'</span>'+(i<3?'<b>'+fmt(b[i])+' <em>ns</em></b><small>Baseline　'+ns(a[i])+'</small>':'<b class="'+(r.failed?'red':'')+'">'+pct(r.delta)+'</b><small>'+r.wins+' / '+r.runs.length+' above '+pct(r.threshold)+'</small>')+'</div>').join('')
 rows=r.messages.map((m,i)=>({m,i,a:r.trace[0][i],b:r.trace[1][i],d:r.trace[1][i]-r.trace[0][i]}))
 let start=0,stops=[]
 $('mix').innerHTML=['Add','Cancel','Match'].map((t,i)=>{
  let n=rows.filter(x=>Math.floor(x.m[0]/2)===i).length,f=100*n/r.n
  stops.push(colors[i]+' '+start+'% '+(start+=f)+'%')
  return '<div><span class="dot" style="--c:'+colors[i]+'">'+t+'</span><b>'+fmt(n)+'</b><small>'+f.toFixed(1)+'%</small></div>'
 }).join('')
 $('ring').style.background='conic-gradient('+stops.join(',')+')'
 $('ring').innerHTML='<div><b>'+fmt(r.n)+'</b><small>messages</small></div>'
 list('top',rows.filter(x=>x.d>0).sort((a,b)=>b.d-a.d).slice(0,5))
 $('evidence').textContent='Each batch uses the median time per message across seven alternating replays. At least 80% of batches must exceed the calibrated p99 threshold. '+r.calibration.length+' control bursts used. '+(r.small?'Reduced to '+r.small+' messages. ':'')+'Matching result digest · '+r.digest+' · '+r.labels.join(' → ')
 table('pairs',['Batch','Base p50','New p50','Base p99','New p99','Base p99.9','New p99.9'],r.runs.map(([a,b],i)=>[i+1,...a.flatMap((v,k)=>[ns(v),ns(b[k])])]))
 $('perf').textContent=JSON.stringify(r.counters||'Hardware counters not recorded',null,2)
 page=0;$('query').value='';$('kind').selectedIndex=0;records();tab('overview')
}
$('export').onclick=()=>{
 const buf=new ArrayBuffer(4+16*r.n),view=new DataView(buf)
 view.setUint32(0,0x4c423031)
 r.messages.forEach((m,i)=>m.forEach((v,j)=>view.setUint32(4+16*i+4*j,v,true)))
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([buf]));a.download='burst-'+r.digest+'.lb';a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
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
load('demo').then(x=>render(x,'Saved run'))
load('benchmark').then(b=>{
 const score=k=>b.rows.filter(x=>x[k].hit).length+'/10'
 $('score').textContent='Mutation '+score('mutation')+'　 ·　 Random '+score('random')
 $('method').textContent='Recorded synthetic test · '+b.seconds+' seconds per strategy per fault, seed '+b.seed+'. Cells show the number of attempts and the confirmed p99 change. A tie gives no evidence of a search advantage.'
 const cell=x=>x.hit?x.count+' attempts · '+pct(x.delta):'Missed'
 table('results',['Fault','Trigger','Mutation','Random','Reduced size (mutation)'],b.rows.map(x=>[x.fault,names[x.fault],cell(x.mutation),cell(x.random),x.mutation.shrunk??'—']))
})
load('controls').then(c=>$('control').textContent=c.alarms+' alarms in '+c.trials+' held-out trials at a '+pct(c.threshold)+' threshold. This small sample does not establish a production false alarm rate.')
