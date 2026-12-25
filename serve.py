"""Local dashboard. No command strings or Git refs accepted over HTTP."""
import json
import argparse
from pathlib import Path
import secrets
from http.server import SimpleHTTPRequestHandler, HTTPServer

from engine import build, pin, generate, calibrate
from lb import measure, compile_pair

PORT=8042
HOST=f'127.0.0.1:{PORT}'
root=Path('runs/ui')
parser=argparse.ArgumentParser()
parser.add_argument('--base')
parser.add_argument('--head')
args=parser.parse_args()
labels=compile_pair([args.base,args.head],root)
libs=[root/'a.so',root/'b.so']
cpu=pin()
a=build(libs[0])


class Dashboard(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kw):
        super().__init__(*args,directory='web',**kw)

    def end_headers(self):
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        super().end_headers()

    def do_POST(self):
        if (self.path!='/run' or self.headers.get('Host')!=HOST or
                self.headers.get('Origin')!='http://'+HOST or
                self.headers.get('Content-Type')!='application/json'):
            return self.send_error(403)
        try:
            length=int(self.headers['Content-Length'])
            if not 0<length<512:
                raise ValueError()
            body=json.loads(self.rfile.read(length))
            n,seed,fault=[int(body[k]) for k in ('size','seed','fault')]
            if n not in (512,1024,2048,4096) or not 0<=seed<2**32 or not 0<=fault<=10:
                raise ValueError()
        except (KeyError,ValueError,TypeError,OverflowError):
            return self.send_error(400)
        threshold,drift=calibrate(a,4800,n=max(1024,n))
        report=measure(root/secrets.token_hex(6),libs,labels,generate(a,n,seed),
                       seed,fault,cpu,threshold,drift)
        self.send_response(200)
        self.send_header('Content-Type','application/json')
        self.end_headers()
        self.wfile.write(json.dumps(report).encode())


print('Open http://'+HOST,flush=True)
HTTPServer(('127.0.0.1',PORT),Dashboard).serve_forever()
