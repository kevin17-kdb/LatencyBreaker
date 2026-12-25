"""Equal wall-clock budgets. A hit must complete independent confirmation on time."""
from engine import build, pin, generate, compare, calibrate, save
import time
import random
import json
import argparse
from pathlib import Path

LIMITS = [(0,65),(0,60),(1,80),(5,95),(0,90),(5,160)]


def search(a,b,seed,fault,seconds,threshold,evolve,start=None,n=1024):
    rng=random.Random(seed)
    pool=[]
    count=0
    end=time.monotonic()+seconds
    while time.monotonic()<end:
        params=[rng.randint(*bounds) for bounds in LIMITS]
        if count==0 and start:
            params=start
        elif evolve and pool and rng.random()<.8:
            parent=rng.choice(pool)[1]
            k=rng.randrange(6)
            params=[v if i==k else parent[i] for i,v in enumerate(params)]
        stream=rng.getrandbits(32)
        data=generate(a,n,stream,params)
        screen=compare(a,b,data,fault,3,threshold,3)
        count+=1
        pool=sorted(pool+[(screen['delta'],params)],reverse=True)[:5]
        if screen['delta']>threshold:
            result=compare(a,b,data,fault,9,threshold)
            if result['failed'] and time.monotonic()<=end:
                return dict(hit=True,count=count,seed=stream,params=params,
                            delta=result['delta']),data
    return dict(hit=False,count=count),None


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--seconds',type=float,default=1)
    p.add_argument('--seed',type=int,default=42)
    p.add_argument('--out',default='runs/benchmark')
    args=p.parse_args()
    cpu=pin()
    a,b=map(build,['build/a.so','build/b.so'])
    threshold,drift=calibrate(a,4800)
    path=Path(args.out)
    path.mkdir(exist_ok=True,parents=True)
    rows=[]
    for fault in range(1,11):
        row={'fault':fault}
        for evolve in [fault%2,1-fault%2]:
            key='mutation' if evolve else 'random'
            row[key],data=search(a,b,args.seed+fault,fault,args.seconds,threshold,evolve)
            if data:
                save(path/f'{key}-{fault}.lb',data)
        print(row,flush=True)
        rows.append(row)
    (path/'benchmark.json').write_text(json.dumps(dict(cpu=cpu,seconds=args.seconds,
        seed=args.seed,threshold=threshold,rows=rows),indent=2))
