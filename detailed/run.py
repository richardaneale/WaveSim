"""Build and run the WaveSim slice in a user-local MSYS environment."""
from pathlib import Path
import argparse, hashlib, json, os, shutil, subprocess, time
from check import gaps, read, tmp

here=Path(__file__).resolve().parent
root=tmp.parent
def shell(script,**opts):
    env=dict(os.environ,HOME='/tmp',TMPDIR='/tmp',BASILISK='/basilisk/src')
    env['PATH']=str(root/'usr/bin')+os.pathsep+env['PATH']
    return subprocess.run([root/'usr/bin/bash.exe','-ec','export PATH=/usr/bin:$BASILISK; '+script],
                          cwd=tmp,env=env,check=True,**opts)

def build():
    archive=here/'basilisk.tar.gz'
    if hashlib.sha256(archive.read_bytes()).hexdigest()!='ab82d30e2825e9632580b7870e6be390fab656962a1667ccc0baac27d36261a5':
        raise RuntimeError('Unexpected Basilisk source archive')
    tmp.mkdir(exist_ok=True,parents=True)
    if not (root/'basilisk/src/qcc.exe').exists():
        subprocess.run(['tar','-xzf',archive,'-C',root],check=True)
        shell('cd /basilisk/src; cp config.gcc config; make -C ast; make qcc')
    shutil.copyfile(here/'plunge.c',tmp/'plunge.c')
    shell('cd /tmp; qcc -disable-dimensions -O2 plunge.c -o wavesim -lm')

def package(name,n,amp,slope,seconds,out):
    data=list(read(tmp/(name+'.dat')))
    log=(tmp/(name+'.log')).read_text().splitlines()
    stats=[list(map(float,row.split())) for row in log if row and row[0].isdigit()]
    count=round(seconds*60)+1
    if len(data)<count or len(stats)<count:raise RuntimeError('Incomplete recording')
    clip=dict(dx=6/n,x0=0,x1=6,z0=0,z1=1.5,bed=[[0,0],[2.55,0],[6,3.45*slope]],
              fps=60,amplitude=amp,slope=slope,frames=[],diagnostics=[])
    for j,(t,segments) in enumerate(data[:count]):
        if abs(t-j/60)>.00001 or abs(stats[j][1]-t)>.0001:raise RuntimeError('Timestamp mismatch')
        g=gaps(segments,6/n)
        clip['frames'].append([x for line in segments for x in line])
        clip['diagnostics'].append([stats[j][2],stats[j][3],len(g)])
    path=here/(out+'.js')
    temp=path.with_suffix('.tmp')
    temp.write_text('window.breakerClip='+json.dumps(clip,separators=(',',':'),allow_nan=False))
    temp.replace(path)
    print(path,count,'frames',sum('warning' in row for row in log),'warnings')
    print('Peak absolute VOF area change',max(abs(s[0]-stats[0][2]) for s in clip['diagnostics']))
    print('Max sampled face divergence after initialization',max(s[1] for s in clip['diagnostics'][1:]))
    print('Peak multivalued columns',max(s[2] for s in clip['diagnostics']))

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--cells',type=int,choices=[256,512,1024],default=512)
    parser.add_argument('--amplitude',type=float,default=.44)
    parser.add_argument('--slope',type=float,default=.22)
    parser.add_argument('--seconds',type=float,default=1.1)
    parser.add_argument('--build',action='store_true')
    args=parser.parse_args()
    if not (.0<=args.amplitude<=.55 and .12<=args.slope<=.32 and .1<=args.seconds<=3):
        parser.error('Use amplitude 0–0.55, slope 0.12–0.32 and duration 0.1–3')
    if args.build or not (tmp/'wavesim.exe').exists() or (here/'plunge.c').stat().st_mtime>(tmp/'wavesim.exe').stat().st_mtime:
        build()
    start=time.monotonic()
    # End slightly after the final requested sample to avoid floating point endpoint loss.
    end=(round(args.seconds*60)+.1)/60
    shell(f'cd /tmp; ./wavesim {args.cells} {args.amplitude} {end} {args.slope} >custom.dat 2>custom.log')
    print('Wall seconds',time.monotonic()-start)
    package('custom',args.cells,args.amplitude,args.slope,args.seconds,'custom')

