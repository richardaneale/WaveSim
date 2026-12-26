"""Exercise recording and executable reuse without an installed solver."""
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

with patch.dict(os.environ, LOCALAPPDATA=os.environ.get("LOCALAPPDATA", ".")):
    import server


class SolverCacheTest(unittest.TestCase):
    def test_build_and_recording_invalidation(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            src = root / "basilisk/src"
            header = src / "grid/multigrid.h"
            gcc = root / "usr/bin/gcc.exe"
            source = root / "train.c"
            for f in (header, gcc, src / "qcc.exe", src / "two-phase.h"):
                f.parent.mkdir(parents=True, exist_ok=True)
                f.write_bytes(b"initial")
            (src / "vof.h").write_bytes(b"c[] += dt*cs[]*(flux[] - flux[1]")
            source.write_bytes(b'#include "two-phase.h"\nprintf("@ %.9f",Y0);')
            (root / "tmp").mkdir()

            def compile_solver(command, *, cwd, **kwargs):
                self.assertIn(server.COMPILE, command[-1])
                (cwd / "train.exe").write_bytes(b"solver")

            with (patch.multiple(server, MSYS=root, TMP=root / "tmp", CACHE=root / "cache",
                                 SOURCE=source, TOTAL=1, COMPILE=server.COMPILE),
                  patch.object(server.subprocess, "CREATE_NO_WINDOW", 0, create=True),
                  patch.object(server.subprocess, "run", side_effect=compile_solver) as build,
                  patch.object(server.subprocess, "Popen") as solve,
                  patch.object(server.audit_volume, "measure", return_value={"peak_percent": 0})):
                proc = solve.return_value.__enter__.return_value
                proc.stdout = [b"@ 0 2097152", b"# 0"]
                proc.wait.return_value = proc.poll.return_value = 0

                def check(builds, runs, data=b"256", audit=False):
                    for _ in range(2):
                        job = server.Job(data, audit)
                        job.compute()
                        self.assertEqual(job.frames, [b"[[],[0.0,2097152]]"])
                        self.assertEqual(job.budget is not None, audit)
                        self.assertEqual((build.call_count, solve.call_count), (builds, runs))

                check(1, 1)
                check(1, 2, data=b"256 edited")
                header.touch()
                check(1, 2)
                for i, path in enumerate((header, gcc, src / "qcc.exe", source), start=2):
                    path.write_bytes(path.read_bytes() + b" changed")
                    check(i, i+1)
                server.COMPILE += " -g"
                check(6, 7)
                check(7, 8, audit=True)
                check(7, 8)
                with patch.object(server.audit_volume, "sources", return_value={"train.c": b"new audit"}):
                    check(8, 9, audit=True)
                check(8, 9, audit=True)
