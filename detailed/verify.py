"""Regression tests on the shipped VOF recordings, independent of the renderer."""
import json,math
from pathlib import Path
from check import gaps

def assert_clip(name,n):
    clip=json.loads(Path(__file__).with_name(name+'.js').read_text().split('=',1)[1])
    assert clip['dx']==6/n and len(clip['frames'])==67
    area=clip['diagnostics'][0][0]
    peak=0
    for index,frame in enumerate(clip['frames']):
        assert len(frame)%6==0 and all(map(math.isfinite,frame))
        volume,divergence,count=clip['diagnostics'][index]
        assert abs(volume-area)<1e-4
        if index:assert divergence<.1
        segments=[frame[i:i+6] for i in range(0,len(frame),6)]
        cols=gaps(segments,clip['dx'])
        assert count==len(cols)
        if index==51:
            jets=[(x,z) for x,z in cols if len(z)==3 and z[1]-z[0]>.08 and z[2]-z[1]>.035]
            assert len(jets)>=3
            print(name,'0.85 s, representative folded column',jets[len(jets)//2])
        if index==54 and n==512:
            assert any(4.5<x<4.7 and abs(z-.22*(x-2.55))<clip['dx'] and u>2
                       for x,z,X,Z,u,w in segments)
        peak=max(peak,count)
    print(name,'peak number of columns with 3+ crossings',peak)
assert_clip('coarse',256)
assert_clip('fine',512)
