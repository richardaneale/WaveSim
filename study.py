"""Run the same Basilisk mesh study as the editor, using the local recording cache."""
import argparse
import json
from pathlib import Path
import subprocess
import sys

import server


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('case', type=Path, nargs='?', help='saved regular-wave case (default Surf)')
    parser.add_argument('--output', type=Path, help='write summary JSON to this path')
    args = parser.parse_args()
    root = Path(__file__).resolve().parent
    case = (json.loads(args.case.read_text(encoding='utf8-sig')) if args.case else
            json.loads((root/'detailed/demo.js').read_text().split('=',1)[1])['case'])
    results = []
    for cells in (256,512,1024):
        print(f'Computing or loading {cells} cells', file=sys.stderr, flush=True)
        job = server.Job(server.encode({**case, 'cells':cells}), audit=True)
        job.compute()
        proc = subprocess.run(['node','detailed/study-cli.cjs'], cwd=root, check=True,
                              input=b'\n'.join([json.dumps({**case,'cells':cells}).encode(),*job.frames]),
                              stdout=subprocess.PIPE)
        results.append({**json.loads(proc.stdout), 'budget':job.budget,
                        'balance':job.budget['peak_percent']})
    summary = json.dumps(results, indent=2, allow_nan=False)
    if args.output:
        args.output.write_text(summary+'\n',encoding='utf8')
    print(summary)


if __name__ == '__main__':
    main()
