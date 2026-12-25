"""Linux replay primitives. All timings are nanoseconds."""
import ctypes as c
import math
import os
import statistics
import struct
from pathlib import Path

U = c.c_uint32
T = c.c_uint64
DEFAULT = [24, 12, 16, 50, 10, 100]


def build(path):
    lib = c.CDLL(str(Path(path).resolve()))
    lib.replay.argtypes = [c.c_void_p, U, c.POINTER(T), c.c_int]
    lib.replay.restype = T
    lib.generate.argtypes = [c.c_void_p, U, U, c.POINTER(c.c_int)]
    lib.generate.restype = None
    return lib


def generate(lib, n, seed, params=DEFAULT):
    buf = c.create_string_buffer(n * 16)
    lib.generate(buf, n, seed, (c.c_int * 6)(*params))
    return buf.raw


def save(path, data):
    Path(path).write_bytes(b'LB01' + data)


def read(path):
    raw = Path(path).read_bytes()
    if raw[:4] != b'LB01' or not 0 < len(raw)-4 <= 16000000 or (len(raw)-4)%16:
        raise ValueError('Invalid LB01 file')
    if any(m[0] > 4 for m in struct.iter_unpack('<4I', raw[4:])):
        raise ValueError('Invalid opcode')
    return raw[4:]


def quantiles(values):
    s = sorted(values)
    return [s[math.ceil(q*len(s))-1] for q in (.5,.99,.999)]


def compare(a, b, data, fault=0, pairs=9, threshold=.25, repeats=7, raw=None):
    n = len(data)//16
    buffers = [(T*n)(), (T*n)()]
    runs, traces = [], [[], []]
    batch = [[], []]
    for i in range(-2, pairs*repeats):
        hashes = [0, 0]
        for j in (range(2) if i%2==0 else (1, 0)):
            hashes[j] = (a,b)[j].replay(data,n,buffers[j],fault if j else 0)
        if hashes[0] != hashes[1]:
            raise ValueError('Trade or final book digest mismatch')
        if i >= 0:
            for j in range(2):
                if raw is not None:
                    raw.write(bytes(buffers[j]))
                batch[j].append(list(buffers[j]))
            if (i+1)%repeats:
                continue
            for j in range(2):
                traces[j].append([sorted(col)[repeats//2] for col in zip(*batch[j])])
                batch[j].clear()
            runs.append([quantiles(x[-1]) for x in traces])
    summary = [[statistics.median(r[j][k] for r in runs) for k in range(3)]
               for j in range(2)]
    ratios = [r[1][1]/max(1,r[0][1])-1 for r in runs]
    delta = statistics.median(ratios)
    wins = sum(x > threshold for x in ratios)
    trace = [[statistics.median(col) for col in zip(*group)] for group in traces]
    return dict(n=n, summary=summary, runs=runs, delta=delta, wins=wins,
                threshold=threshold, failed=wins>=math.ceil(.8*pairs),
                digest=f'{hashes[0]:016x}', trace=trace)


def pin(cpu=None):
    cpu = min(os.sched_getaffinity(0)) if cpu is None else cpu
    os.sched_setaffinity(0,{cpu})
    if os.sched_getaffinity(0)!={cpu}:
        raise RuntimeError('CPU pinning unavailable')
    return cpu


def calibrate(a, seed, trials=10, n=1024):
    drift = [abs(compare(a,a,generate(a,n,seed+i),pairs=5)['delta'])
             for i in range(trials)]
    return max(.25,1.5*max(drift)), drift
