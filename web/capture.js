const offlineViewer=typeof saved!=='undefined'
const limit=16384
const eventNames=['bid','ask','cancel','market_buy','market_sell']
function validateEvents(events){
 if(!events.length||events.length>limit)throw Error('Choose 1 to 16,384 events.')
 events.forEach((row,i)=>{
  const [op,id,price,qty]=row
  if(row.length!==4||row.some(x=>!Number.isInteger(x)||x<0||x>4294967295)||
     op>4||!id||(op<2)!==Boolean(price)||(op!==2)!==Boolean(qty))
   throw Error('Invalid event '+(i+1)+'. Check the operation, positive ID, integer price and quantity.')
 })
 return events
}
function parseCSV(text){
 const lines=text.trim().split(/\r?\n/)
 const header=lines.shift().toLowerCase().split(',').map(x=>x.trim()).join(',')
 const timed=header==='op,id,price,qty,baseline_ns,candidate_ns'
 if(!timed&&header!=='op,id,price,qty')throw Error('Use op,id,price,qty and optionally baseline_ns,candidate_ns.')
 const trace=timed?[[],[]]:null
 const events=validateEvents(lines.map((line,i)=>{
  const [op,...args]=line.split(',').map(x=>x.trim())
  if(args.length!==(timed?5:3))throw Error('Incorrect column count at event '+(i+1)+'.')
  if(timed)for(const j of [0,1]){
   const value=args[3+j]
   if(!/^\d+(\.\d+)?$/.test(value)||+value>1e15)throw Error('Invalid timing at event '+(i+1)+'.')
   trace[j].push(+value)
  }
  return [eventNames.indexOf(op.toLowerCase()),...args.slice(0,3).map(x=>/^\d+$/.test(x)?Number(x):NaN)]
 }))
 return {events,trace}
}
function parseBurst(buf){
 const view=new DataView(buf)
 if(buf.byteLength<20||view.getUint32(0)!==0x4c423031||(buf.byteLength-4)%16)
  throw Error('Expected an LB01 burst file.')
 return validateEvents(Array.from({length:(buf.byteLength-4)/16},(_,i)=>
  [0,1,2,3].map(k=>view.getUint32(4+i*16+4*k,true))))
}
function toTicks(value,places){
 if(!/^\d+(\.\d+)?$/.test(value))throw Error('Invalid market number.')
 const [whole,fraction='']=value.split('.')
 if(/[1-9]/.test(fraction.slice(places)))throw Error('Unsupported market precision.')
 const ticks=Number(whole+fraction.slice(0,places).padEnd(places,'0'))
 if(ticks>4294967295||!ticks)throw Error('Market value outside the supported range.')
 return ticks
}
// A level is represented by one local order. Remove stale levels before any adds.
function snapshotConverter(){
 let previous=new Map(),serial=0,last=-1
 return frame=>{
  if(!Number.isSafeInteger(frame.lastUpdateId))throw Error('Invalid depth update.')
  if(frame.lastUpdateId<=last)return []
  const next=new Map(),events=[]
  ;[frame.bids,frame.asks].forEach((side,op)=>{
   if(!Array.isArray(side)||!side.length||side.length>20)throw Error('Invalid market depth.')
   for(const [rawPrice,rawQty] of side){
    const price=toTicks(rawPrice,2),qty=toTicks(rawQty,5),key=op+'-'+price
    if(next.has(key))throw Error('Duplicate price level.')
    const before=previous.get(key)
    next.set(key,before&&before[3]===qty?before:[op,++serial,price,qty])
   }
  })
  if(Math.max(...frame.bids.map(x=>+x[0]))>=Math.min(...frame.asks.map(x=>+x[0])))
   throw Error('Crossed snapshot. Capture again.')
  for(const [key,row] of previous)if(next.get(key)!==row)events.push([2,row[1],0,0])
  for(const [key,row] of next)if(previous.get(key)!==row)events.push(row)
  previous=next
  last=frame.lastUpdateId
  return events
 }
}
async function postLocal(path,body){
 const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 const json=await response.json()
 if(!response.ok)throw Error(json.error||'Local server returned an error.')
 return json
}
function downloadBytes(bytes,name){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([bytes]));a.download=name;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function saveBurst(messages,name){
 const buf=new ArrayBuffer(4+16*messages.length),view=new DataView(buf)
 view.setUint32(0,0x4c423031)
 messages.forEach((m,i)=>m.forEach((v,j)=>view.setUint32(4+16*i+4*j,v,true)))
 downloadBytes(buf,name+'.lb')
}
let timings=null,events=[],source='CSV',socket=null,timer=null,reading=false
function preview(note){
 $('captureNote').textContent=note
 $('csvModel').hidden=!timings
 $('eventCount').textContent=fmt(events.length)+' events'
 $('eventSource').textContent=source
 $('saveEvents').disabled=$('measureEvents').disabled=!events.length||!!socket||reading
 $('stopFeed').disabled=!socket
 $('startFeed').disabled=$('symbol').disabled=$('uploadEvents').disabled=!!socket||reading
 $('preview').hidden=!events.length
 if(events.length)table('preview',['#','Operation','Order ID','Price ticks','Quantity'],
  events.slice(-6).map(([op,id,p,q],i)=>[Math.max(0,events.length-6)+i+1,ops[op],id,p||'—',q||'—']))
}
function stopFeed(note){
 clearTimeout(timer)
 const active=socket
 socket=null
 if(active)active.close()
 preview(note)
}
$('startFeed').onclick=()=>{
 source=$('symbol').value
 events=[]
 timings=null
 const convert=snapshotConverter()
 let frames=0
 try{
  const ws=new WebSocket('wss://stream.binance.com:443/ws/'+source.toLowerCase()+'@depth20@100ms')
  socket=ws
  preview('Connecting to public depth snapshots…')
  timer=setTimeout(()=>stopFeed(events.length?'60-second capture finished.':'No snapshots received. Check network availability or import a file.'),60000)
  ws.onmessage=e=>{
   if(socket!==ws)return
   try{
    const changes=convert(JSON.parse(e.data))
    if(events.length+changes.length>limit)return stopFeed('Event limit reached. Saved complete snapshots only.')
    events.push(...changes)
    preview('Receiving depth snapshots · '+(++frames)+' received')
    if(events.length>=2048)stopFeed('Target reached. Capture stopped at a complete snapshot.')
   }catch(err){stopFeed(err.message)}
  }
  ws.onerror=()=>{if(socket===ws)stopFeed('Feed unavailable. Check your connection or import a file.')}
  ws.onclose=()=>{if(socket===ws)stopFeed('Feed disconnected. Review any events captured before the disconnect.')}
 }catch{stopFeed('WebSocket unavailable here. Import an event file instead.')}
}
$('stopFeed').onclick=()=>stopFeed('Capture stopped.')
$('uploadEvents').onclick=()=>$('eventsFile').click()
$('eventsFile').onchange=async e=>{
 const file=e.target.files[0]
 if(!file||socket||reading)return
 events=[]
 timings=null
 reading=true
 source=file.name.toLowerCase().endsWith('.lb')?'LB01':'CSV'
 preview('Checking events…')
 let note
 try{
  if(file.size>1048576)throw Error('File exceeds 1 MiB.')
  if(source==='CSV'){
   const parsed=parseCSV(await file.text())
   events=parsed.events
   timings=parsed.trace
   if(timings){
    const model=learnDelay(events,timings)
    $('csvResult').textContent=model?model.useful?
     'Higher delay · '+model.path+' · '+model.count+' held-out matches averaged '+ns(Math.round(model.mean))+' extra.':
     'No reliable higher-delay pattern on the held-out messages.':
     'Include at least 80 timed events to train the model.'
    $('csvStats').textContent=model?'Tested on '+model.held+' events · Model error '+model.modelError.toFixed(1)+' ns vs '+model.constantError.toFixed(1)+' ns for a constant prediction. These supplied timings do not decide a release.':''
   }
  }else events=parseBurst(await file.arrayBuffer())
  note=file.name+' · Validated in file order'
 }catch(err){note=err.message}
 reading=false
 e.target.value=''
 preview(note)
}
$('template').onclick=()=>downloadBytes('op,id,price,qty\nbid,1,10000,20\nask,2,10001,5\nmarket_buy,3,0,2\ncancel,1,0,0\n','example-events.csv')
$('saveEvents').onclick=()=>saveBurst(events,source+'-capture')
$('measureEvents').onclick=async()=>{
 if(!events.length||socket||reading)return
 reading=true
 preview('Calibrating and replaying both C++ builds…')
 let note
 try{
  const result=await postLocal('/events',{source,events})
  render(result,'Local replay')
  note='Replay complete. View the results in Replay lab.'
 }catch(err){note=err.message}
 reading=false
 preview(note)
}
$('measureEvents').hidden=offlineViewer
$('offlineHelp').hidden=!offlineViewer
preview('Select a data source to get started.')

load('demo').then(x=>{if(!r)render(x,'Saved run')})
