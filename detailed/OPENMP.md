# OpenMP startup benchmark

Keep the serial solver for now. All three OpenMP configurations took longer in this short test on Windows.

Run `python detailed/omp_probe.py` from the repository root with the [local toolchain](README.md). It compiles two temporary copies of [train.c](train.c) at `-O2`, adding `-fopenmp` to one. Both copies print interface segments in a separate serial loop to preserve ordering and report the actual team size from inside the grid loop. The probe uses the Surf bed at 1024 × 128 cells for 0.2 simulated seconds. Each timing includes launching the executable and capturing its output. Compilation and comparison are excluded.

| Build | Wall time over three runs (s) | Median (s) |
|---|---|---:|
| Serial | 3.992, 4.096, 3.988 | 3.992 |
| OpenMP, 1 thread | 4.551, 4.307, 4.303 | 4.307 |
| OpenMP, 2 threads | 4.868, 4.782, 4.933 | 4.868 |
| OpenMP, 4 threads | 6.518, 6.011, 5.834 | 6.011 |

The runs used varied order. A separate 256-cell regression job ran concurrently during testing. Every configuration reached the last sample in 38 steps and emitted seven complete frames. The recorded fraction bytes, timestamps and printed solver diagnostics agreed. Four-thread runs showed differences in facet text. An additional serial versus four-thread check found two differing lines with identical parsed numeric values.

The test ends before breaking. It measures startup on this machine and cannot establish speed or numerical agreement through impact and backwash. Before enabling threads, repeat over the full wave train on an idle machine and compare the time steps, phase fields, gauge traces and mesh-study metrics. Keep the water audit serial until its shared flux accumulator has a tested parallel reduction. The probe leaves the installed solver, study builds and recording cache untouched.
