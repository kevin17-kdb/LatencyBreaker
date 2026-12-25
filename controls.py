from engine import build, generate, compare, pin, calibrate
import json

cpu=pin()
a,b=map(build,['build/a.so','build/b.so'])
threshold, drift=calibrate(a,4800)
holdout=[compare(a,b,generate(a,1024,i),threshold=threshold) for i in range(50)]
print(json.dumps(dict(cpu=cpu,threshold=threshold,calibration=drift,
                      alarms=sum(x['failed'] for x in holdout), trials=len(holdout))))
