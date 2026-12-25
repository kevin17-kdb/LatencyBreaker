// Dependency-free DOM stub for dashboard behavior. Does not test pixel layout.
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm')
const offline=process.argv.includes('--offline')
const html=fs.readFileSync(offline?'LatencyBreaker.html':'web/index.html','utf8')
const script=offline?html.split('<script>')[1].split('</script>')[0]:fs.readFileSync('web/app.js','utf8')
const component=()=>({style:{},classList:{toggle(){},contains(){return false}},
 selectedIndex:0,value:'',clientWidth:790,clientHeight:248,
 getBoundingClientRect(){return {left:0}},add(){},querySelectorAll(){return []}})
const el=Object.fromEntries([...html.matchAll(/id="([\w-]+)"/g)].map(m=>[m[1],component()]))
const tabs=['overview','messages','bench'].map(tab=>({...component(),dataset:{tab}}))
const stats=[component(),component(),component()]
el.aggregate.querySelectorAll=()=>stats
const flow=[component(),component(),component()]
el.mix.querySelectorAll=()=>flow
const context={document:{getElementById:id=>el[id],querySelectorAll:q=>q==='nav button'?tabs:[],
 documentElement:component()},window:{scrollTo(){}},Option:class{},
 fetch:async path=>({json:async()=>JSON.parse(fs.readFileSync('web/'+path,'utf8'))})}
vm.runInNewContext(script,context)
setImmediate(async()=>{
 assert.equal(el.status.textContent,'Regression detected')
 assert.equal(el.delta.textContent,'+213.9%')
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
 assert.equal(el.wins.textContent,'1 of 9 batches exceeded the limit')
 el.theme.onclick()
 assert.match(el.score.textContent,/10\/10/)
 console.log(offline?'Standalone passed':'Server UI passed')
})
