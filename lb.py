import argparse
import gzip
import json
from pathlib import Path
import shutil
import struct
import subprocess as sp
import sys
import time

from engine import build, pin, generate, save, read, calibrate, compare, DEFAULT
from shrink import shrink
from search import search

FLAGS=['g++','-std=c++20','-O3','-fPIC','-shared','-fno-gnu-unique']
FAULTS=['Clean build','Deep cancellation','Bid at depth','Wide ask','Large market buy',
        'Market sell at depth','Cancel streak','Best bid','Ask streak','Deep queue','Large market sell']


def compile_pair(refs,root):
    labels=[]
    for key,ref in zip('ab',refs):
        dest=root/key
        dest.mkdir(exist_ok=True,parents=True)
        if ref:
            sha=sp.check_output(['git','rev-parse','--verify','--end-of-options',ref+'^{commit}'],text=True).strip()
            (dest/'book.hpp').write_bytes(sp.check_output(['git','show',sha+':src/book.hpp']))
            labels.append(sha)
        else:
            shutil.copy('src/book.hpp',dest)
            labels.append('Working tree')
        shutil.copy('src/replay.cpp',dest)
        sp.run(FLAGS+[str(dest/'replay.cpp'),'-o',str(root/(key+'.so'))],check=True)
    return labels


def counters(lib,path,fault):
    if not shutil.which('perf'):
        return {'error':'perf unavailable'}
    cmd=['perf','stat','-x,','-e','cache-misses,branch-misses,page-faults',
         sys.executable,'profile_book.py',str(lib),str(path),str(fault)]
    p=sp.run(cmd,capture_output=True,text=True)
    return {'ok':p.returncode==0,'stat':p.stderr[:1500]}


def measure(root,libs,labels,data,seed,fault,cpu,threshold,drift,reduce=False,perf=False):
    root.mkdir(exist_ok=True,parents=True)
    save(root/'burst.lb',data)
    a,b=map(build,libs)
    with gzip.open(root/'samples.gz','wb',compresslevel=1) as raw:
        result=compare(a,b,data,fault,threshold=threshold,raw=raw)
    result.update(seed=seed,fault=fault,name=FAULTS[fault],cpu=cpu,labels=labels,
                  calibration=drift,messages=list(struct.iter_unpack('<4I',data)),
                  timestamp=int(time.time()),small=None)
    if reduce and result['failed']:
        reduced=shrink(a,b,data,fault,threshold)
        if reduced:
            save(root/'small.lb',reduced)
            result['small']=len(reduced)//16
    if perf:
        path=root/('small.lb' if result['small'] else 'burst.lb')
        result['counters']=[counters(lib,path,fault if j else 0) for j,lib in enumerate(libs)]
    (root/'report.json').write_text(json.dumps(result,separators=(',',':')))
    return result


def main():
    p=argparse.ArgumentParser()
    p.add_argument('--base')
    p.add_argument('--head')
    p.add_argument('--cpu',type=int)
    p.add_argument('--seed',type=int,default=42)
    p.add_argument('--size',type=int,default=1024,choices=range(1,65537),metavar='N')
    p.add_argument('--fault',type=int,default=0,choices=range(11))
    p.add_argument('--input')
    p.add_argument('--out',default='runs/latest')
    p.add_argument('--shrink',action='store_true')
    p.add_argument('--perf',action='store_true')
    p.add_argument('--search',type=float,default=0,metavar='SECONDS')
    p.add_argument('--params',nargs=6,type=int,default=DEFAULT)
    args=p.parse_args()
    if not (all(0<=x<=100 for x in args.params[:5]) and args.params[2] and 1<=args.params[5]<=160):
        p.error('Invalid generator parameters')
    if args.search and args.input:
        p.error('Choose either search or an exact replay')
    root=Path(args.out)
    labels=compile_pair([args.base,args.head],root)
    libs=[root/'a.so',root/'b.so']
    cpu=pin(args.cpu)
    a,b=map(build,libs)
    data=read(args.input) if args.input else generate(a,args.size,args.seed,args.params)
    threshold,drift=calibrate(a,4800,n=min(16384,max(1024,len(data)//16)))
    seed=None if args.input else args.seed
    if args.search:
        meta,found=search(a,b,args.seed,args.fault,args.search,threshold,True,args.params,args.size)
        (root/'search.json').write_text(json.dumps(meta))
        if found:
            data,seed=found,meta['seed']
    result=measure(root,libs,labels,data,seed,args.fault,cpu,threshold,drift,args.shrink,args.perf)
    print('REGRESSION' if result['failed'] else 'PASS',f"p99 {result['delta']:+.1%}",
          f"limit {threshold:.1%}",root/'report.json')
    return 1 if result['failed'] else 0


if __name__=='__main__':
    sys.exit(main())
