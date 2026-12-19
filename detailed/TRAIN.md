# Continuous wave train · Basilisk v1

Launch WaveSim.cmd serves the editor on this computer. The opening Surf recording is a 20 s integration of train.c sampled at 30 Hz including both endpoints. A replay seeks through saved frames. It never advances the fluid state. Use **Run Basilisk** to start a new continuous calculation. The boundary drives every wave, with no reset between crests. The output stops at 20 seconds.

## Inputs and model

The 401 editor elevations are piecewise linearly interpolated onto a uniform 256 × 32, 512 × 64 or 1024 × 128 grid in a 14.972 m × 1.8715 m vertical slice beginning at x = −2.813 m. Cell widths are 58.48, 29.24 and 14.62 mm. The bed is an embedded solid with no slip. Features narrower than a cell may disappear. The surface starts at the selected still level. Tide and terrain retain their shared upward-positive datum. A pressure outlet vents the top. The right wall reflects water if reached. Keep a sufficiently high, dry end on the right when studying run-up. Leave open water at the generator.

The [Basilisk](https://basilisk.fr/src/INSTALL) build and material properties match the [isolated pulse](README.md), with g = 9.82 m/s², adaptive time steps capped at 8 ms and pressure tolerance 1e−4. The wavemaker uses a depth-uniform boundary velocity. With d the initial inlet depth and h the water column integral of phase fraction including fluid capacity, the imposed velocity is

    c × (H × ramp × cos(2πt/T + phase) − (h − d)) / max(h, d/2)

Here c is the finite-depth linear phase speed at the generator. The raised cosine ramp takes one period. The incoming characteristic sets the nominal trough-to-crest H and the feedback term lets returning waves leave approximately. This is a simplified absorption boundary. Actual heights and reflection depend on depth, amplitude and period. Heights comparable with the inlet depth and short waves on coarse grids are poorly resolved. The model supports regular waves at normal incidence only. The 3D display repeats the slice. Foam and droplets use modelled effects from segment positions, slopes and velocities. The gauge uses the lowest raw crossing, which can include a bubble boundary or isolated sheet.

## Observations on this workstation

Surf has 0.50 m initial depth, H = 0.30 m and T = 2.20 s. The bed rises at 16% from x = 0.60 m and flattens at +0.57 m.

| Check | Observed result |
|---|---|
| 256 cells, Surf | 32.93 s wall time for 20 s, 4055 steps |
| 512 cells, Surf | 251.8 s wall time for 20 s, 7907 steps |
| 256 cells, edited Surf | 32.16 s through the HTTP service, 601 frames |
| Zero forcing, same bed, 256 cells, 20 s | Peak sampled speed 0.001314 m/s, peak area change 1.68 × 10⁻⁶ m² |
| 512 cells, t = 4.80 s | Near x = 3.576 m the three raw intersections lie at about −0.022, +0.033 and +0.117 m. The upper segment moved shoreward at 2.69 m/s and down at 0.78 m/s. |
| Edited Surf, t = 6.333 s | Interface-cell horizontal velocity +0.8409 m/s at x = 2 m and −0.7301 m/s at x = 3 m. At 7.367 s the latter flow was shoreward again. |

The edit adds a 4 cm Gaussian centred at x = 1 m, e-folding width 0.55 m. The test demonstrates coexisting return and incoming flow in a single evolving solution. Both meshes show recurring multiple crossings. At 4.8 s the fine lip is only about three cells thick. Individual folds, impact times and thin swash films are mesh-sensitive. The diagnostic counts three-crossing columns in the surf zone with a gap above 0.7 cells, liquid thickness above 0.4 cells and upper horizontal velocity above 0.4 m/s. This can include detached spray. These are numerical demonstrations, not laboratory validation. The zero-forcing residual is nonzero. Peak sampled face divergence in the forced runs was 0.0631 and 0.1064 s⁻¹ respectively. These recordings alone cannot establish a water budget. The [mesh study](STUDY.md) measures net transport during dedicated runs of the unedited case.

## Recheck

From the project root run `python verify_train.py` for the 256-cell edited case and cached replay. Delete no files to rerun. Change the bed or source to create a new cache key. Run `python detailed/train_check.py detailed/demo.js` for the raw crossing report, `node train-smoke.js` for the UI lifecycle and `node detailed/smoke.cjs` for the standalone renderer. The separate [NOAA](../beach/README.md) and [Aalborg](../README.md) results apply to their own models and experiments.

## Front face and cross-section

New runs record the water fraction in each fluid cell as a byte alongside each frame's original PLIC surface segments. Runs of identical bytes are compressed down each column. The viewer interpolates the 50% water contour, aligns transitions with nearby segments within the cell-centre bounds, and clips water to the bed. It keeps disconnected wet intervals separate. Features below the mesh spacing, including thin films, may be lost. The phase field controls the two cut faces only. Gauge readings, CSV velocities and the extruded surface still use the original segments.

Run `node detailed/occupancy-test.cjs` to compare the displayed fill with every replay frame at cell centres more than one cell above the bed. Run `node detailed/section-test.cjs` for the frame 596 regression, lip cavity and dry-bank checks. Older single-pulse recordings retain the segment-only fallback.
