"""Local dashboard. No command strings or Git refs accepted over HTTP."""
import json
import argparse
from pathlib import Path
import secrets
from http.server import SimpleHTTPRequestHandler, HTTPServer

from engine import build, pin, generate, calibrate
from lb import measure, compile_pair
from inputs import encode_events, explain

PORT=8042
HOST=f'127.0.0.1:{PORT}'
root=Path('runs/ui')
parser=argparse.ArgumentParser()
parser.add_argument('--base')
parser.add_argument('--head')
parser.add_argument('--model', help='Optional local model on port 11434')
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

    def reply(self, obj, status=200):
        data=json.dumps(obj).encode()
        self.send_response(status)
        self.send_header('Content-Type','application/json')
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        if (self.path not in ('/run','/events','/explain') or self.headers.get('Host')!=HOST or
                self.headers.get('Origin')!='http://'+HOST or
                self.headers.get('Content-Type')!='application/json'):
            return self.send_error(403)
        try:
            length=int(self.headers['Content-Length'])
            if not 0<length<1024*1024:
                raise ValueError('Invalid request size.')
            body=json.loads(self.rfile.read(length))
            if self.path=='/explain':
                if not args.model:
                    return self.reply({'error':'Start python3 serve.py --model MODEL with a local model running on port 11434.'},503)
                try:
                    return self.reply(explain(args.model,body))
                except (OSError,ValueError,KeyError,TypeError,IndexError):
                    return self.reply({'error':'Local model unavailable or returned invalid text. Check the model name and port 11434.'},502)
            if self.path=='/events':
                data=encode_events(body['events'])
                source=body['source']
                if source not in ('CSV','LB01','BTCUSDT','ETHUSDT'):
                    raise ValueError('Unknown input type.')
                n,seed,fault=len(data)//16,None,0
            else:
                n,seed,fault=[int(body[k]) for k in ('size','seed','fault')]
                if n not in (512,1024,2048,4096) or not 0<=seed<2**32 or not 0<=fault<=10:
                    raise ValueError('Invalid replay options.')
                data=generate(a,n,seed)
                source='Generated'
        except (KeyError,ValueError,TypeError,OverflowError,RecursionError) as exc:
            return self.reply({'error':str(exc)[:160]},400)
        target=root/secrets.token_hex(6)
        try:
            threshold,drift=calibrate(a,4800,n=max(1024,n))
            report=measure(target,libs,labels,data,seed,fault,cpu,threshold,drift)
        except ValueError as exc:
            return self.reply({'error':str(exc)},422)
        report['source']=source
        report['reconstructed']=source in ('BTCUSDT','ETHUSDT')
        (target/'report.json').write_text(json.dumps(report))
        self.reply(report)


print('Open http://'+HOST,flush=True)
HTTPServer(('127.0.0.1',PORT),Dashboard).serve_forever()
