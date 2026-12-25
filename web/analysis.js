// Small CART regression tree for repeatable candidate-minus-baseline delay.
// Fit only on earlier messages. The final 30% evaluates the learned pattern.
function learnDelay(messages,trace){
 const n=messages.length
 if(n<80)return null
 const cut=Math.floor(n*.7)
 let streak=0,prev=-1
 const data=messages.map(([op,id,p,q],i)=>{
  streak=prev===op?streak+1:1
  prev=op
  return {x:[0,1,2,3,4].map(k=>Number(k===op)).concat([q,p,streak]),y:trace[1][i]-trace[0][i]}
 })
 const train=data.slice(0,cut),test=data.slice(cut)
 const sorted=train.map(t=>t.y).sort((a,b)=>a-b)
 const low=sorted[Math.floor(cut*.01)],high=sorted[Math.ceil(cut*.99)-1]
 const label=['bid add','ask add','cancel','market buy','market sell','quantity','price','same-operation streak']
 for(const t of train)t.target=Math.max(low,Math.min(high,t.y))
 const leaves=[]
 const minCount=Math.max(8,Math.ceil(.025*cut))
 function fit(items,path){
  const sum=items.reduce((a,b)=>a+b.target,0),m=items.length
  let best=1e-6,split=null
  if(path.length<3&&m>=2*minCount){
   for(let k=0;k<label.length;k++){
    const order=items.slice().sort((a,b)=>a.x[k]-b.x[k])
    let left=0
    for(let j=1;j<m;j++){
     left+=order[j-1].target
     if(j<minCount||m-j<minCount||order[j-1].x[k]===order[j].x[k])continue
     const gain=left*left/j+(sum-left)**2/(m-j)-sum**2/m
     if(gain>best){best=gain;split={k,v:order[j-1].x[k]}}
    }
   }
  }
  if(!split){
   const leaf={path,prediction:sum/m,observed:[]}
   leaves.push(leaf)
   return ()=>leaf
  }
  const {k,v}=split,condition=t=>t.x[k]<=v
  const a=fit(items.filter(condition),path.concat(k<5?'exclude '+label[k]:label[k]+' ≤ '+v))
  const b=fit(items.filter(t=>!condition(t)),path.concat(k<5?label[k]:label[k]+' > '+v))
  return t=>condition(t)?a(t):b(t)
 }
 const predict=fit(train,[])
 let modelError=0,constantError=0
 for(const t of test){
  const leaf=predict(t)
  leaf.observed.push(t.y)
  modelError+=Math.abs(t.y-leaf.prediction)
  constantError+=Math.abs(t.y-sorted[Math.floor(cut/2)])
 }
 const hot=leaves.sort((a,b)=>b.prediction-a.prediction)[0]
 const mean=hot.observed.reduce((a,b)=>a+b,0)/Math.max(1,hot.observed.length)
 return {cut,held:test.length,modelError:modelError/test.length,constantError:constantError/test.length,
         path:hot.path.join(' · '),mean,count:hot.observed.length,
         useful:modelError<constantError&&hot.observed.length>=5&&mean>0&&hot.path.length>0}
}

function analyzeReport(report,counts){
 const model=report.n<=65536?learnDelay(report.messages,report.trace):null
 $('aiTitle').textContent='No reliable delay pattern'
 $('aiText').textContent='The model needs 80 to 65,536 measured events. The release check still uses the paired timings.'
 $('aiStats').textContent='Insufficient training data'
 if(model){
  if(model.useful){
   $('aiTitle').textContent='Higher delay · '+model.path
   $('aiText').textContent='On the last '+fmt(model.held)+' messages, '+model.count+' matched this pattern. They averaged '+ns(Math.round(model.mean))+' of extra latency. '+(report.fault?'This run includes an artificial delay.':'Profile the matching operations before changing code.')
  }else{
   $('aiText').textContent='This run did not validate a higher-delay group with enough examples and lower prediction error than a constant estimate. Use the measured trace for diagnosis.'
  }
  $('aiStats').textContent='Trained on '+fmt(model.cut)+' · Tested on '+fmt(model.held)+' · Mean absolute error '+model.modelError.toFixed(1)+' ns vs '+model.constantError.toFixed(1)+' ns for a constant prediction'
 }
 $('modelOutput').textContent=''
 $('explain').disabled=false
 $('explain').onclick=async()=>{
  $('explain').disabled=true
  $('modelOutput').textContent='Asking your local model…'
  const evidence={events:report.n,p99Base:report.summary[0][1],p99New:report.summary[1][1],
    changePct:report.delta*100,limitPct:report.threshold*100,over:report.wins,batches:report.runs.length,
    syntheticFault:report.fault||0,worstAdd:counts[0],worstCancel:counts[1],worstMarket:counts[2]}
  try{
   const result=await postLocal('/explain',evidence)
   if(r===report)$('modelOutput').textContent=result.model+' · Unverified suggestion\n'+result.answer
  }catch(err){if(r===report)$('modelOutput').textContent=err.message}
  finally{if(r===report)$('explain').disabled=false}
 }
 $('explain').hidden=offlineViewer
 $('modelHint').textContent=offlineViewer?'The decision tree runs in this file. For optional language model advice, launch python3 serve.py --model MODEL.':'Optional explanation sends only numeric summary metrics to your configured local model. No order IDs or code are sent.'
}
