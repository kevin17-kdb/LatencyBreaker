import sys
from engine import build,read,T

lib,path,fault=sys.argv[1:]
data=read(path)
n=len(data)//16
buf=(T*n)()
worker=build(lib)
for _ in range(max(100,1000000//n)):
    worker.replay(data,n,buf,int(fault))
