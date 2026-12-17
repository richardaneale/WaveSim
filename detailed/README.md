# WaveSim · Plunging breaker

Open [index.html](index.html) in Edge. Click Restart to watch the whole pulse at quarter speed. Inspect 0.80–0.95 s in Cross-section and step with arrow keys. The steep case strikes the slope, while the gentler case has deeper water under the jet. Export interface writes each reconstructed segment and its cell velocity in SI units. The recording is independent of the main editor's gauges, waveform and terrain.

## Generate a local clip

After completing the Windows setup below, run this example from the WaveSim folder in PowerShell.

    python detailed/run.py --cells 256 --amplitude 0.44 --slope 0.22 --seconds 1.1

Wait for the recording summary, refresh and choose Local run. The script replaces custom.js after a successful calculation. Do one run at a time. Use 512 cells to reproduce the fine mesh. A 256 cell, 1.2 s run took 31 s on this workstation. A finer run takes minutes. Computation is offline. Rendering uses WebGL2, with a simple 2D fallback. The domain ends at a wall 6 m from the left edge. Interpret the short initial impact window only. Larger pulses or longer runs can overshoot the top or hit the wall. Unstable inputs and under-resolved cases can produce misleading results.

### Windows setup

To build from this project's pinned source on Windows x64 use Python 3.15, Windows tar and curl. No elevation, WSL or GPU toolkit needed.

    python detailed/toolchain.py
    python detailed/run.py --build --cells 256 --amplitude 0 --seconds 0.3
    python detailed/verify.py
    node detailed/smoke.cjs

The first command extracts 30 [MSYS2 packages](https://repo.msys2.org/msys/x86_64/) under %LOCALAPPDATA%/WaveSim/msys. It verifies package hashes from the bundled package index. The build extracts the supplied [Basilisk source](https://basilisk.fr/basilisk/basilisk.tar.gz) dated by retrieval on 16 December 2026 and pinned by SHA256 in run.py. The archive contains COPYING (GNU GPL v3). The C case is provided under GPL v3. This user-local port uses GCC 16.2, GNU make and the [Basilisk qcc setup](https://basilisk.fr/src/INSTALL), building only ast and qcc. MSYS2 is an experimental Windows configuration. Raw results are in the toolchain's tmp/custom.dat and custom.log. Each diagnostic row gives step, seconds, VOF area, maximum absolute face divergence, peak speed in either fluid and step size. Frame zero contains the initial velocity guess before projection.

## What was measured

Basilisk centred incompressible Navier–Stokes with momentum-conserving geometric VOF, embedded no-slip bed, reduced gravity 9.81 m/s² and surface tension 0.072 N/m. Water/air densities 998.2/1.2 kg/m³ and dynamic viscosities 0.001/0.0000181 Pa s. Pressure outlet at the top, closed sides and slip horizontal floor. Uniform 512 × 128 or 256 × 64 cells, adaptive steps capped at 2 ms, pressure tolerance 1e−5. Output 60 Hz. The slope starts at x = 2.55 m. Still depth is 0.40 m. The deliberately steep initial sech² pulse is centred at 1.45 m with 0.44 m added elevation and an approximate right-going velocity field. It is a synthetic breaking stress test outside small-amplitude theory. It does not reproduce WC3 or establish real-world impact timing.

| Check | Result |
|---|---|
| Zero amplitude, 256 cells, 0.30 s | Zero speed and divergence, constant VOF area |
| Steep, 256 cells, t = 0.85 s | Crossings at x = 4.277 m at elevations 0.430, 0.633 and 0.691 m |
| Steep, 512 cells, t = 0.85 s | Crossings at x = 4.295 m at 0.415, 0.613 and 0.668 m |
| Fine impact proxy | Leading fast liquid reaches within one cell of the slope near x = 4.61 m at 0.90 s |
| Steep, 256 / 512, 0–1.10 s | Peak absolute VOF area changes 7.99e−6 / 5.21e−6 m² per metre of width |
| Maximum sampled divergence after initialization | 0.0315 / 0.0208 per second, coarse / fine |

Area sums f Δ² over cells with nonzero fluid capacity, following the [embedded VOF convention](https://basilisk.fr/src/vof.h). It is a numerical conservation diagnostic with a cut-cell bias. No integrated outlet budget or impact-pressure validation. The first recorded frame precedes pressure projection. The replay counts columns with at least three raw segment intersections up to x = 5.6 m. Spray, reconstruction gaps and bubbles also affect the count. A fine 55 mm lip spans about 4.7 cells here. This resolves a fold qualitatively. Jet thickness, entrainment and microscopic breakup need more refinement.

The renderer stitches nearby segment endpoints and repeats the cross-section along the crest. Foam is a decaying visual tracer seeded by steep moving faces, overhangs and downward impacts. Deterministic droplets inherit local velocity plus a modelled launch impulse and follow gravity. White water intensity and droplet size are uncalibrated. Thin sheets can show seams. The slice cannot predict alongshore breakup, repeated wave trains or compressed air pressure.
