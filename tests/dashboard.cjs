// Dependency-free DOM stub for dashboard behavior. Does not test pixel layout.
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm')
const offline=process.argv.includes('--offline')
const html=fs.readFileSync(offline?'LatencyBreaker.html':'web/index.html','utf8')
const script=offline?html.split('<script>')[1].split('</script>')[0]:['analysis','app','capture'].map(f=>fs.readFileSync('web/'+f+'.js','utf8')).join('\n')
const component=()=>({style:{},classList:{toggle(){},contains(){return false}},
 selectedIndex:0,value:'',clientWidth:790,clientHeight:248,
 getBoundingClientRect(){return {left:0}},add(){},querySelectorAll(){return []}})
const el=Object.fromEntries([...html.matchAll(/id="([\w-]+)"/g)].map(m=>[m[1],component()]))
const tabs=['overview','data','messages','bench'].map(tab=>({...component(),dataset:{tab}}))
const stats=[component(),component(),component()]
el.aggregate.querySelectorAll=()=>stats
const flow=[component(),component(),component()]
el.mix.querySelectorAll=()=>flow
const context={document:{getElementById:id=>el[id],querySelectorAll:q=>q==='nav button'?tabs:[],
 documentElement:component()},window:{scrollTo(){}},Option:class{},
 fetch:async path=>({json:async()=>JSON.parse(fs.readFileSync('web/'+path,'utf8'))})}
vm.runInNewContext(script,context)
assert.equal(context.parseCSV('op,id,price,qty\nbid,1,123,5\ncancel,1,0,0').events.length,2)
const recorded=JSON.parse(fs.readFileSync('web/demo.json','utf8'))
const csv='op,id,price,qty,baseline_ns,candidate_ns\n'+recorded.messages.map(([op,...args],i)=>[
 ['bid','ask','cancel','market_buy','market_sell'][op],...args,recorded.trace[0][i],recorded.trace[1][i]].join(',')).join('\n')
const parsed=context.parseCSV(csv)
assert.equal(JSON.stringify(parsed.events),JSON.stringify(recorded.messages))
assert.equal(JSON.stringify(parsed.trace),JSON.stringify(recorded.trace))
assert.equal(context.learnDelay(parsed.events,parsed.trace).useful,true)
assert.throws(()=>context.parseCSV('op,id,price,qty\nbid,1,1.5,1'))
const convert=context.snapshotConverter()
const frame={lastUpdateId:1,bids:[['10.10','2.00000000']],asks:[['10.11','1.50000000']]}
assert.equal(JSON.stringify(convert(frame)),'[[0,1,1010,200000],[1,2,1011,150000]]')
assert.equal(convert(frame).length,0)
frame.lastUpdateId++
frame.bids=[['10.10','1.20000000']]
assert.equal(JSON.stringify(convert(frame)),'[[2,1,0,0],[0,3,1010,120000]]')
assert.equal(context.learnDelay([],[]),null)
assert.throws(()=>context.toTicks('1.456',2))
const binary=Buffer.alloc(20)
binary.write('LB01')
binary.writeUInt32LE(2,4)
binary.writeUInt32LE(17,8)
assert.equal(JSON.stringify(context.parseBurst(binary.buffer)),'[[2,17,0,0]]')
setImmediate(async()=>{
 assert.equal(el.status.textContent,'Regression detected')
 assert.equal(el.delta.textContent,'+213.9%')
 assert.match(el.aiTitle.textContent,/cancel/)
 assert.match(el.aiStats.textContent,/Trained on 716/)
 assert.equal(el.measureEvents.hidden,offline)
 assert.equal(el.explain.hidden,offline)
 assert.match(el.insight.textContent,/10 of the 10 largest delays involve cancellations/)
 assert.match(el.plot.innerHTML,/<svg/)
 for(const b of stats)b.onclick()
 el.plot.onclick({clientX:210})
 assert.equal(el.range.hidden,false)
 el.range.onclick()
 assert.equal(el.matches.textContent,'1,024 messages')
 el.inspect.onclick()
 assert.equal(el.matches.textContent,'242 messages')
 assert.match(el.records.innerHTML,/#94</)
 el.next.onclick()
 assert.match(el.page.textContent,/Page 2/)
 for(let i=0;i<3;i++){
  flow[i].onclick()
  assert.equal(el.matches.textContent,[703,242,79][i]+' messages')
 }
 el.example.value='clean'
 await el.example.onchange()
 assert.equal(el.status.textContent,'Check passed')
 assert.equal(el.delta.textContent,'+4.2%')
 assert.match(el.aiTitle.textContent,/No reliable/)
 assert.equal(el.wins.textContent,'1 of 9 batches exceeded the limit')
 el.theme.onclick()
 assert.match(el.score.textContent,/10\/10/)
 console.log(offline?'Standalone passed':'Server UI passed')
})
