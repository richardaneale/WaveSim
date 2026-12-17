"""End-to-end solver check. Uses the same HTTP service as Launch WaveSim.cmd."""
import json
import math
import threading
import time
import urllib.request
from pathlib import Path

import server

def request(url,data=None):
    with urllib.request.urlopen(urllib.request.Request(url,
            data=json.dumps(data).encode() if data else None,
            headers={'Content-Type':'application/json'}),timeout=15) as response:
        return json.load(response)

def velocity(frame,x):
    crossings=[]
    for i in range(0,len(frame),6):
        a,b,c,d,u,w=frame[i:i+6]
        if min(a,c)<=x<max(a,c):
            crossings.append((b+(x-a)*(d-b)/(c-a),u))
    return min(crossings)[1] if crossings else None

def run(url,case):
    jid=request(url,case)['id']
    frames=[]
    while True:
        result=request(f'{url}/{jid}?from={len(frames)}')
        assert not result.get('error'),result.get('error')
        assert len(result['phase'])==len(result['frames'])
        assert all(sum(word >> 8 for word in row[1:]) == case['cells']**2//8 for row in result['phase'])
        frames.extend(result['frames'])
        if result['done']:break
        if not result['frames']:time.sleep(.2)
    assert len(frames)==601
    assert all(len(frame)%6==0 and all(map(math.isfinite,frame)) for frame in frames)
    return frames

if __name__=='__main__':
    recording=json.loads((Path(__file__).parent/'detailed/demo.js').read_text().split('=',1)[1])
    assert len(recording['frames'])==601
    case=recording['case']
    case['cells']=256
    original=dict(case)
    case['bed']=[v+.04*math.exp(-((i*14.972/400-2.813-1)/.55)**2) for i,v in enumerate(case['bed'])]
    with server.ThreadingHTTPServer(('127.0.0.1',0),server.Handler) as http:
        threading.Thread(target=http.serve_forever,daemon=True).start()
        url=f'http://127.0.0.1:{http.server_port}/api/run'
        try:
            frames=run(url,case)
            assert frames==run(url,case)
            for x in (2.,3.):
                print('x',x,'m, u at 6.333 s',velocity(frames[190],x),'m/s')
            assert velocity(frames[190],2)>.25
            assert velocity(frames[190],3)<-.25
            assert velocity(frames[221],3)>.25
            assert frames[190]!=run(url,original)[190]
            print('PASS edited beach, opposing flow, reversal and cache repeatability')
        finally:
            http.shutdown()


