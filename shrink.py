"""Delta debugging on complete records. Always recheck the final witness."""
from engine import compare, build, read, save, pin
from pathlib import Path
import json


def shrink(a,b,data,fault,threshold):
    def fails(d):
        return compare(a,b,d,fault,9,threshold)['failed']
    if not fails(data):
        return None
    original=data
    parts=2
    while len(data)>16:
        n=len(data)//16
        width=16*((n+parts-1)//parts)
        for i in range(0,len(data),width):
            sub=data[:i]+data[i+width:]
            if sub and compare(a,b,sub,fault,3,threshold,3)['failed'] and fails(sub):
                data=sub
                parts=max(2,parts-1)
                break
        else:
            if parts>=n:
                break
            parts=min(n,parts*2)
    if fails(data):
        return data
    return original if fails(original) else None


if __name__=='__main__':
    pin()
    a,b=map(build,['build/a.so','build/b.so'])
    root=Path('runs/benchmark')
    report=json.loads((root/'benchmark.json').read_text())
    for row in report['rows']:
        for mode in ['random','mutation']:
            if not row[mode]['hit']:
                continue
            stem=f"{mode}-{row['fault']}"
            small=shrink(a,b,read(root/(stem+'.lb')),row['fault'],report['threshold'])
            row[mode]['shrunk']=len(small)//16 if small else None
            if small:
                save(root/(stem+'-small.lb'),small)
            print(stem,row[mode]['shrunk'],flush=True)
    (root/'benchmark.json').write_text(json.dumps(report,indent=2))
