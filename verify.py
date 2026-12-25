"""Reproduce before claiming a fix. Run only on trusted local revisions."""
import argparse
import subprocess as sp
from pathlib import Path
from lb import compile_pair
from engine import pin, calibrate, build, read, compare

p=argparse.ArgumentParser()
p.add_argument('base')
p.add_argument('bad')
p.add_argument('fixed')
p.add_argument('burst')
args=p.parse_args()
root=Path('runs/verification')
compile_pair([args.base,args.bad],root/'before')
compile_pair([args.base,args.fixed],root/'after')
target=root/'after/b'
sp.run(['g++','-std=c++20','-fsanitize=address,undefined','-no-pie','-x','c++','-',
        '-I',str(target),'-o',str(target/'test')],input=Path('src/test.cpp').read_bytes(),check=True)
sp.run([target/'test'],check=True)
pin()
data=read(args.burst)
a=build(root/'before/a.so')
threshold,_=calibrate(a,4800,n=max(1024,min(len(data)//16,16384)))
before=compare(a,build(root/'before/b.so'),data,threshold=threshold)
after=compare(a,build(root/'after/b.so'),data,threshold=threshold)
print(f"Original {before['delta']:+.1%}, patched {after['delta']:+.1%}, threshold {threshold:.1%}")
if not (before['failed'] and not after['failed'] and after['delta']<=threshold):
    raise SystemExit('Fix unconfirmed')
print('Fix confirmed on this burst')
