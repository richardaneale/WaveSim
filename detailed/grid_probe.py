"""Short uniform-grid cost probe. Never changes the app's solver or recordings."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time

def main():
    here = Path(__file__).resolve().parent
    root = Path(os.environ['LOCALAPPDATA']) / 'WaveSim/msys'
    env = dict(os.environ, HOME='/tmp', TMPDIR='/tmp', BASILISK='/basilisk/src')
    env['PATH'] = str(root/'usr/bin') + os.pathsep + env['PATH']
    source = (here/'train.c').read_text()
    case = json.loads((here/'demo.js').read_text().split('=', 1)[1])['case']
    # The release solver keeps its original grid cap. Double both array dimensions here.
    assert 'phase[1024][128]' in source and 'cells!=1024)' in source
    source = source.replace('phase[1024][128]', 'phase[2048][256]')
    source = source.replace('cells!=1024)', 'cells!=1024 && cells!=2048)')
    with tempfile.TemporaryDirectory(dir=root/'tmp', prefix='probe-') as d:
        folder = Path(d)
        (folder/'probe.c').write_text(source, newline='\n')
        subprocess.run([root/'usr/bin/bash.exe', '-ec',
                        'export PATH=/usr/bin:$BASILISK; cd /tmp/'+folder.name+
                        '; qcc -disable-dimensions -O2 probe.c -o probe -lm'],
                       cwd=d, env=env, check=True)
        for cells in [512,1024,2048]:
            data = [cells, case['H'], case['T'], case['tide'], case['phase'], 0.2, case['g'], *case['bed']]
            start = time.perf_counter()
            proc = subprocess.run([folder/'probe.exe'], input=' '.join(map(str,data)).encode(),
                                  capture_output=True, cwd=d, env=env, check=True)
            seconds = time.perf_counter()-start
            frames = [s for s in proc.stdout.splitlines() if s.startswith(b'@')]
            assert len(frames)==7
            assert all(sum(int(v)>>8 for v in s.split()[2:]) == cells*cells//8 for s in frames)
            diag = [s for s in proc.stderr.splitlines() if s[:1].isdigit()]
            assert len(diag)==7
            print(cells, 'cells,', len(frames), 'frames,', round(seconds,3), 's wall,',
                  diag[-1].split()[0].decode(), 'steps,', len(proc.stdout), 'bytes', flush=True)

if __name__=='__main__':
    main()
