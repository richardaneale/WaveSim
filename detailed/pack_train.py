"""Bundle a completed preset calculation for offline preview."""
import json,subprocess,sys
from pathlib import Path
from check import tmp,read

project=Path(__file__).resolve().parents[1]
name=sys.argv[1]
source=tmp/(name+'.in')
case=json.loads(subprocess.check_output(['node','-e',"console.log(JSON.stringify(require('./physics').preset('Surf')))"],cwd=project))
a=source.read_text().split()
case['cells']=int(a[0])
assert list(map(float,a[1:7]))==[case[k] for k in ['H','T','tide','phase','duration','g']]
assert list(map(float,a[7:]))==case['bed']
frames=[]
for t,f in read(tmp/(name+'.dat')):
    assert abs(t-len(frames)/30)<1e-5
    frames.append([x for segment in f for x in segment])
assert len(frames)==601
phase=[]
with (tmp/(name+'.dat')).open() as stream:
    for line in stream:
        if line.startswith('@'):
            fields=line.split()
            phase.append([float(fields[1]),*map(int,fields[2:])])
assert len(phase)==len(frames)
data={'case':case,'phase':phase,'frames':frames,'start':float(sys.argv[2])}
output=project/'detailed/demo.js'
output.with_suffix('.tmp').write_text('window.trainDemo='+json.dumps(data,separators=(',',':'),allow_nan=False))
output.with_suffix('.tmp').replace(output)
