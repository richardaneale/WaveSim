"""Instrument a private copy of the pinned VOF header for the mesh study."""
import hashlib
import math
import subprocess


def prepare(msys, env, source):
    src = msys/'basilisk/src'
    tank = source.read_text()
    vof = (src/'vof.h').read_text()
    marker = 'c[] += dt*cs[]*(flux[] - flux[1]'
    if vof.count(marker) != 1 or '#include "two-phase.h"' not in tank or 'printf("@ %.9f",Y0);' not in tank:
        raise ValueError('Incompatible VOF implementation for the water audit.')
    # Serial solver. Sum both directional sweeps. Internal faces cancel.
    vof = vof.replace(marker, 'netwater += dt*Delta*(flux[] - flux[1]);\n      '+marker)
    tank = tank.replace('#include "two-phase.h"', 'double netwater=0.;\n#include "two-phase.h"')
    tank = tank.replace('printf("@ %.9f",Y0);',
                        'fprintf(stderr,"budget %.9f %.17g %.17g\\n",t,mass,netwater);\n  printf("@ %.9f",Y0);')
    two_phase = (src/'two-phase.h').read_bytes()
    digest = hashlib.sha256(tank.encode()+vof.encode()+two_phase).hexdigest()
    folder = msys/'tmp/wavesim-audit'
    folder.mkdir(exist_ok=True)
    exe = folder/'audit.exe'
    stamp = folder/'build.sha256'
    if not exe.exists() or not stamp.exists() or stamp.read_text() != digest:
        (folder/'audit.c').write_text(tank, newline='\n')
        (folder/'vof.h').write_text(vof, newline='\n')
        (folder/'two-phase.h').write_bytes(two_phase)
        subprocess.run([msys/'usr/bin/bash.exe','-ec',
                        'export PATH=/usr/bin:$BASILISK; cd /tmp/wavesim-audit; '
                        'qcc -disable-dimensions -O2 audit.c -o audit-next -lm'],
                       cwd=folder, env=env, check=True)
        (folder/'audit-next.exe').replace(exe)
        stamp.write_text(digest)
    return exe


def measure(log, total):
    rows = [list(map(float,line.split()[1:])) for line in log.read_bytes().splitlines()
            if line.startswith(b'budget ')]
    if (len(rows) != total or any(len(row) != 3 or not all(map(math.isfinite,row))
                                  or abs(row[0]-j/30)>1e-5 for j,row in enumerate(rows))
            or rows[0][1] <= 0 or abs(rows[0][2])>1e-10):
        raise ValueError('Incomplete solver water audit.')
    initial = rows[0][1]
    peak = max(abs(area-initial-flux) for _,area,flux in rows)
    return dict(initial_area=initial,final_area=rows[-1][1],net_transport=rows[-1][2],
                peak_residual=peak,peak_percent=100*peak/initial)
