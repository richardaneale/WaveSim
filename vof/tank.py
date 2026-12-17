"""Prepare an isolated Aalborg i-VoF run from the immutable Zenodo release."""
import argparse
import csv
import hashlib
import io
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tarfile
import time
import zipfile

SHA = 'c4c096d13d83acae54d962b82692e609e58698ab1a3e032188b751c7c6f5d4c7'
DEFAULT = Path(__file__).resolve().parents[1] / 'data/a.zip'
TOOLS = ('blockMesh checkMesh topoSet refineMesh renumberMesh waveGaugesNProbes '
         'setWaveParameters setWaveField relaxationZoneLayout waveFoam').split()


def prepare(a):
    with a.archive.open('rb') as src:
        if hashlib.file_digest(src, 'sha256').hexdigest() != SHA:
            raise SystemExit('Unexpected archive. Check Andersen_etal_2025.zip SHA256.')
        with zipfile.ZipFile(src) as z:
            packed = z.read('Andersen_etal_2025/iVoF/inputFiles/iVoF_inputFiles.tar.gz')
    a.out.mkdir(parents=True, exist_ok=False)
    prefix = f'inputFiles/iVoF_{a.case}_inputFiles/'
    with tarfile.open(fileobj=io.BytesIO(packed)) as tar:
        for item in tar:
            if item.isfile() and item.name.startswith(prefix):
                rel = Path(item.name[len(prefix):])
                if rel.parts[0] not in ('constant', 'system', '0.orig', 'waveGaugesNProbes'):
                    continue
                dst = a.out / rel
                dst.parent.mkdir(parents=True, exist_ok=True)
                dst.write_bytes(tar.extractfile(item).read())
    shutil.copytree(a.out / '0.orig', a.out / '0')
    (a.out / 'tank.foam').touch()

    def setting(path, name, value):
        p = a.out / path
        s = p.read_text()
        pattern = rf'(?m)^{name}\s+[^;]+;'
        original, = re.findall(pattern, s)
        if value is not None:
            p.write_text(s.replace(original, f'{name} {value};'))
        return value if value is not None else float(original.split()[1][:-1])

    settings = dict(case=a.case, archive_sha256=SHA, solver='waveFoam v2206 serial',
                    fref=setting('system/blockMeshDict', 'fref', a.fref),
                    maxDeltaT=setting('system/controlDict', 'maxDeltaT', a.dt),
                    endTime=setting('system/controlDict', 'endTime', a.end))
    (a.out / 'run.json').write_text(json.dumps(settings, indent=2))
    print(settings)


def diagnostics(folder):
    """Keep each pressure corrector and alpha report in original log order."""
    patterns = dict(time=r'^Time = (\S+)', dt=r'^deltaT = (\S+)',
                    water_fraction=r'Phase-1 volume fraction = (\S+)',
                    continuity_local=r'sum local = ([^,]+),',
                    continuity_global=r', global = ([^,]+),',
                    wall_seconds=r'ClockTime = (\S+)')
    with (folder / 'log.waveFoam').open(errors='replace') as log, \
            (folder / 'diagnostics.csv').open('w', newline='') as out:
        writer = csv.writer(out)
        writer.writerow(['time_s', 'quantity', 'value'])
        t = 0.
        for line in log:
            for name, pattern in patterns.items():
                if m := re.search(pattern, line):
                    v = float(m[1])
                    if name == 'time':
                        t = v
                    else:
                        writer.writerow([t, name, v])


def run(folder):
    version = os.environ.get('WM_PROJECT_VERSION', '').lstrip('v')
    missing = [x for x in TOOLS if not shutil.which(x)]
    if version != '2206' or missing:
        raise SystemExit('Source OpenFOAM v2206 with waves2Foam. Missing: ' + ', '.join(missing))
    start = time.perf_counter()

    def execute(tool, *args, tag=''):
        log = folder / ('log.' + tool + tag)
        print(tool, *args, flush=True)
        with log.open('w') as out:
            subprocess.run([tool, *args], cwd=folder, stdout=out,
                           stderr=subprocess.STDOUT, check=True)
        if tool == 'checkMesh' and 'Mesh OK.' not in log.read_text():
            raise SystemExit(f'Inspect {log} for mesh errors.')

    execute('blockMesh')
    execute('checkMesh', tag='0')
    refinement = folder / 'system/refineMeshDict'
    original = refinement.with_suffix('.orig').read_text()
    for n in ('1', '2'):
        execute('topoSet', tag=n)
        refinement.write_text(original.replace('refZone1', 'refZone' + n))
        execute('refineMesh', '-overwrite', tag=n)
    execute('renumberMesh', '-overwrite')
    for tool in ('waveGaugesNProbes', 'setWaveParameters', 'setWaveField',
                 'checkMesh', 'relaxationZoneLayout'):
        execute(tool)
    try:
        execute('waveFoam')
    finally:
        print('Total wall seconds', time.perf_counter() - start)
        if (folder / 'log.waveFoam').exists():
            diagnostics(folder)


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('case', choices=['WC1', 'WC3', 'WC4'])
    p.add_argument('--out', type=Path, required=True)
    p.add_argument('--archive', type=Path, default=DEFAULT)
    p.add_argument('--run', action='store_true')
    p.add_argument('--fref', type=float)
    p.add_argument('--dt', type=float, help='adaptive step ceiling (seconds)')
    p.add_argument('--end', type=float)
    a = p.parse_args()
    for value in (a.fref, a.dt, a.end):
        if value is not None and not 0 < value < float('inf'):
            p.error('Settings must be positive finite numbers.')
    if a.out.exists():
        p.error('Choose a fresh output directory.')
    prepare(a)
    if a.run:
        run(a.out)
