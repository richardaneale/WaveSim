"""Measure raw multivalued profiles, forward jets and nearshore reversal."""
from check import read,tmp
from pathlib import Path
import sys, math, json

def inspect(segments,n,bed):
    dx=14.972/n
    cols={}
    for a,b,c,d,u,w in segments:
        for i in range(math.floor((min(a,c)+2.813)/dx),math.ceil((max(a,c)+2.813)/dx)):
            x=(i+.5)*dx-2.813
            if min(a,c)<=x<max(a,c):
                z=b+(d-b)*(x-a)/(c-a)
                cols.setdefault(i,[]).append((z,u,w))
    candidates=[]
    for i,col in cols.items():
        s=sorted(col)
        x=(i+.5)*dx-2.813
        if x<-.5 or bed[round(400*(i+.5)/n)]>.05:continue
        if len(s)==3:
            gap=s[1][0]-s[0][0]
            jet=s[2][0]-s[1][0]
            if gap>dx*.7 and jet>dx*.4 and s[2][1]>.4:
                candidates.append([x,gap,jet,s[2][1],s[2][2]])
    return candidates

def report(frames,n,bed):
    seen={}
    for j,f in enumerate(frames):
        found=inspect(f,n,bed)
        if found and len(found)>seen.get(j//30,(0,))[0]:
            seen[j//30]=(len(found),round(j/30,3),*[round(v,3) for v in found[len(found)//2]])
    print('frames',len(frames),'peaks (columns,t,x,gap,jet,u,w)',list(seen.values()))

if __name__=='__main__':
    for name in sys.argv[1:]:
        print(name)
        if name.endswith('.js'):
            d=json.loads(Path(name).read_text().split('=',1)[1].rstrip(';\n'))
            report([[f[i:i+6] for i in range(0,len(f),6)] for f in d['frames']],d['case']['cells'],d['case']['bed'])
        else:
            a=(tmp/(name+'.in')).read_text().split()
            report([f for t,f in read(tmp/(name+'.dat'))],int(a[0]),list(map(float,a[7:])))
