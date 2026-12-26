"""Compare serial and OpenMP startup in a temporary copy of the Surf solver."""
import json
import os
from pathlib import Path
import statistics
import subprocess
import tempfile
import time


def run(folder, env, data, threads):
    start = time.perf_counter()
    proc = subprocess.run([folder / ('parallel.exe' if threads else 'serial.exe')],
                          cwd=folder, input=data, capture_output=True, timeout=90,
                          env=dict(env, OMP_NUM_THREADS=str(threads or 1), OMP_DYNAMIC='FALSE'))
    elapsed = time.perf_counter() - start
    if proc.returncode:
        raise RuntimeError(proc.stderr.decode(errors='replace')[-2000:])
    lines = proc.stdout.splitlines()
    phase = [s for s in lines if s.startswith(b'@')]
    times = [s for s in lines if s.startswith(b'# ') and s[2:3].isdigit()]
    # Preserve frame boundaries and ignore the final Basilisk timing summary.
    facets = [s for s in lines if s in times or (s.strip() and not s.startswith((b'#', b'@')))]
    diag = [s.split() for s in proc.stderr.splitlines() if s[:1].isdigit()]
    teams = [int(s.split()[1]) for s in proc.stderr.splitlines() if s.startswith(b'team ')]
    assert teams == [threads or 1]*7, teams
    assert len(phase) == len(times) == len(diag) == 7, (len(phase), times, diag)
    assert all(sum(int(v)>>8 for v in s.split()[2:]) == 1024*128 for s in phase)
    assert len(facets) > len(times) and all(len(s.split()) == 6 for s in facets if s not in times)
    assert all(abs(float(s.split()[1])-i/30) < 1e-6 for i,s in enumerate(times))
    return elapsed, dict(phase=phase, times=times, facets=facets, diagnostics=diag)


def main():
    here = Path(__file__).resolve().parent
    root = Path(os.environ['LOCALAPPDATA']) / 'WaveSim/msys'
    env = dict(os.environ, HOME='/tmp', TMPDIR='/tmp', BASILISK='/basilisk/src')
    env['PATH'] = str(root/'usr/bin') + os.pathsep + env['PATH']
    case = json.loads((here/'demo.js').read_text().split('=', 1)[1])['case']
    data = [1024, case['H'], case['T'], case['tide'], case['phase'], 0.2, case['g'], *case['bed']]
    payload = ' '.join(map(str, data)).encode()
    source = (here/'train.c').read_text()
    # Keep facet output ordered. Report the actual team size from one grid cell.
    marker = '    if(cs[]>0 && f[]>1.e-6'
    assert source.count(marker) == 1
    source = source.replace(marker, '    if(!col && !row) fprintf(stderr,"team %d\\n",npe());\n'
                            '  }\n  foreach(serial){\n' + marker)
    with tempfile.TemporaryDirectory(dir=root/'tmp', prefix='omp-') as d:
        folder = Path(d)
        (folder/'probe.c').write_text(source, newline='\n')
        subprocess.run([root/'usr/bin/bash.exe', '-ec',
                        'export PATH=/usr/bin:$BASILISK; cd /tmp/'+folder.name+
                        '; qcc -disable-dimensions -O2 probe.c -o serial -lm'
                        '; qcc -disable-dimensions -O2 -fopenmp probe.c -o parallel -lm'],
                       cwd=d, env=env, check=True)
        reference = None
        timings = {n: [] for n in (0, 1, 2, 4)}
        for order in ((0, 1, 2, 4), (4, 2, 1, 0), (2, 0, 4, 1)):
            for n in order:
                elapsed, outputs = run(folder, env, payload, n)
                reference = reference or outputs
                different = [k for k in reference if reference[k] != outputs[k]]
                if 'facets' in different:
                    changes = [(a, b) for a, b in zip(reference['facets'], outputs['facets'],
                                                       strict=True) if a != b]
                    numeric = [(a, b) for a, b in changes if a.startswith(b'#') or b.startswith(b'#')
                               or list(map(float, a.split())) != list(map(float, b.split()))]
                    print('Facet changes', len(changes), 'numeric changes', len(numeric), numeric[:1])
                timings[n].append(elapsed)
                print(n or 'serial', round(elapsed, 3), 's, steps',
                      int(outputs['diagnostics'][-1][0]), 'differing fields', different, flush=True)
        for n, times in timings.items():
            print(n or 'serial', 'median', round(statistics.median(times), 3), 's')


if __name__ == '__main__':
    main()
