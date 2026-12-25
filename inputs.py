"""Boundary between the local dashboard and native replay."""
import json
import struct
from urllib.request import Request, ProxyHandler, build_opener, HTTPRedirectHandler

MAX_EVENTS = 16384


def encode_events(rows):
    if not isinstance(rows, list) or not 1 <= len(rows) <= MAX_EVENTS:
        raise ValueError('Expected 1 to 16,384 events.')
    output = bytearray()
    for i, row in enumerate(rows, 1):
        if (not isinstance(row, list) or len(row) != 4 or
                any(type(x) is not int or not 0 <= x < 2**32 for x in row)):
            raise ValueError(f'Invalid integer fields at event {i}.')
        op, order, price, qty = row
        if (op > 4 or not order or (op < 2) != bool(price) or (op != 2) != bool(qty)):
            raise ValueError(f'Invalid operation, order ID, price or quantity at event {i}.')
        output.extend(struct.pack('<4I', *row))
    return bytes(output)


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def explain(model, evidence):
    """Only aggregate numeric evidence is accepted. Keep raw orders on device."""
    keys = ('events', 'p99Base', 'p99New', 'changePct', 'limitPct', 'over',
            'batches', 'syntheticFault', 'worstAdd', 'worstCancel', 'worstMarket')
    if not isinstance(evidence, dict) or any(
        type(evidence.get(k)) not in (int,float) or not -1e15 < evidence[k] < 1e15 for k in keys
    ):
        raise ValueError('Invalid report metrics.')
    prompt = ('Analyze C++ order book replay aggregates in nanoseconds. worstAdd, worstCancel '
              'and worstMarket count events among up to ten largest positive delays. '
              'A nonzero syntheticFault means injected cost. Only 80% or more batches above '
              'the limit fail the check. Give one plausible explanation, one C++ profiling '
              'step and one verification experiment in under 100 words. Distinguish hypotheses '
              'from observations. Do not claim hardware facts or a verified fix.\n' +
              json.dumps({k:evidence[k] for k in keys}))
    data = json.dumps({'model':model, 'messages':[{'role':'user','content':prompt}],
                       'max_tokens':400, 'stream':False}).encode()
    req = Request('http://127.0.0.1:11434/v1/chat/completions',data,
                  headers={'Content-Type':'application/json'})
    with build_opener(ProxyHandler({}), NoRedirect()).open(req,timeout=60) as response:
        answer = json.loads(response.read(262144))['choices'][0]['message']['content']
    if not isinstance(answer,str) or not answer.strip():
        raise ValueError('Empty model response.')
    return {'model':model,'answer':answer[:4000]}
