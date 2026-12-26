# WaveSim · Coastal laboratory

Shape a seabed, watch waves break over it and measure how the returning water meets the next wave. WaveSim is an experimental coastal wave simulator. The 3D breaker view extends a two-dimensional calculation across the beach. Foam and spray are visual effects.

**[Try WaveSim in your browser](https://richardaneale.github.io/WaveSim/)** · [Give feedback](https://github.com/richardaneale/WaveSim/issues/new/choose) · [Help with development](CONTRIBUTING.md)

**[▶ Watch the 29-second demo](https://richardaneale.github.io/WaveSim/WaveSim-Basilisk-demo.mp4)** · See how a raised sandbar changes where waves break. The final comparison shows both 512-cell Basilisk runs at the same simulation time.

[![WaveSim demo showing a curling wave above the beach](WaveSim-preview.jpg)](https://richardaneale.github.io/WaveSim/WaveSim-Basilisk-demo.mp4)

## A note from the project creator

I’ve used AI to build WaveSim so far, and I have very little coding experience. I’d love to work with experienced developers who can help me improve the simulator and learn how the code works along the way.

I’m especially interested in what happens when a wave curls over, hits the beach and draws back into the next wave. If you spot something that looks wrong, tell me where to look. A short explanation of why it happens, a code review or a small fix would all be welcome. [Join the conversation](https://github.com/richardaneale/WaveSim/issues).

## Try it out

Press **Play** to see the recorded Surf case. For immediate experiments, choose **Beach**, edit the slope and press **Run beach flow**. The online demo supports replays, the JavaScript models and CSV export. Use a desktop browser with WebGL2.

## Investigate a breaking wave

Open **2D analysis** to inspect a recorded wave, then pin a cell and zoom in on the lip. Select **Mesh study** to see how sensitive the measurements are to grid spacing. **Show Surf results** always refers to the unedited reference. A new study of your own bed needs the local Windows solver.

- [Physics and numerical methods](detailed/METHODS.md) explains the equations, boundaries and observations.
- [Mesh study](detailed/STUDY.md) defines the seven checks and their limits.
- [Contour experiment](detailed/CONTOUR.md) compares the rendered water with a single contour.
- [Breaking-wave research](detailed/RESEARCH.md) covers turbulence, physical validation, adaptive meshes and the 2048-cell startup test.

## Run locally

[Download the ZIP](https://github.com/richardaneale/WaveSim/archive/refs/heads/main.zip) and extract it, or clone this repository. Open **index.html** for offline playback. For new Basilisk calculations on Windows x64, install Python and complete the [toolchain setup](detailed/README.md#windows-setup) first.


Double-click **Launch WaveSim.cmd** on Windows. Keep its window open while computing. The main editor opens on a recorded 20-second Surf case. Directly opening [index.html](index.html) supports replay and the JavaScript models. The local service is needed to compute Basilisk cases. For the separate single-pulse experiment see [Plunging breaker](detailed/index.html).

## Edit and run a wave train

1. Play **Surf** and slow playback to 0.25×. Select **Raise** or **Lower** in the section and drag across the seabed. Edits invalidate the old recording and show a linear preview.
2. Set regular wave height and period. Leave approach at 0° and lateral relief at zero. Choose 256 cells for a quick trial, 512 for more detail or 1024 for the finest mesh. Press **Run Basilisk**. This restarts from still water with the edited bed. Editing during a run cancels it. The 20 s window contains successive waves in a single calculation. No fluid reset occurs between waves.
3. Frames arrive while the solver runs. Pause or scrub available frames. Stop retains the frames received so far. Completed cases are cached under %LOCALAPPDATA%/WaveSim/recordings by mesh, bed, tide, forcing and solver build. The build fingerprint covers the solver source, compiler command, qcc, GCC and Basilisk headers. Audited studies and ordinary playback have separate caches. Recordings made before this change stay on disk and need a fresh calculation on first use. The solver runs serially. See the [OpenMP benchmark](detailed/OPENMP.md) for measured startup costs. Use one server and one active calculation at a time. Save case stores settings, not a movie. Open case requests the matching cached result or recomputes it.
4. Pick a gauge and export CSV. Elevation is the lowest recorded interface crossing strictly above the interpolated seabed, measured relative to still water. Velocity in this mode is the horizontal velocity in that crossing's cell. Positive points shoreward. Blanks mean no crossing. Detached sheets, bubbles, thin films and gaps in the segment reconstruction can affect both readings.

The backend listens only on 127.0.0.1. The service builds detailed/train.c with qcc when needed. The last fresh calculation logs diagnostics to %LOCALAPPDATA%/WaveSim/recordings/latest.log. The solver runs on CPU. The GPU renders an extruded vertical slice with visual foam and spray. See [wave train evidence](detailed/TRAIN.md) for checks and limitations.

### Replay preparation

The progress bar shows how many available frames have their foam and spray history ready. You can move the slider while preparation runs. A jump ahead may briefly wait for that history. Paused playback also prepares compact cross-sections in the background, with a 64 MiB limit for the packed section data. Packed geometry uses 32-bit values for display and exact column indices for alignment. On the 601-frame 1024-cell Surf recording, packed sections fell from 92.2 to 46.1 MiB. A second forward pass required no section rebuilds. This figure excludes raw frames, foam history and GPU memory. The GPU reuses its water buffer and keeps the bed fixed for each run. These changes affect viewing and leave the Basilisk calculation unchanged.

## Compare the solver and the renderer

Choose **2D analysis** on the Surf replay or a new Basilisk run to expand the sections and hide the perspective view. **Compare views** shows the 3D camera above the same two sections. Both sections share the timeline and axes. The camera moves independently. Step through frames with the arrows or use the replay shortcuts for the curl at frame 144 and the previous slit location at frame 596.

Point at a cell to read its centre coordinates and recorded water percentage. Click or tap to pin a cell, then use **+** and **−** to zoom both sections around that point. Click the magnification to reset. Use **Whole tank** to inspect offshore. Horizontal and vertical scales can differ.

The upper section shows the recorded 8-bit water fractions without smoothing. Zero also represents solid cells. The gold line follows the input bed. Intersected cells can contain water even if their centres fall below the bed. The lower section shows the reconstructed wet intervals used for the 3D cut face, clipped to the bed. Toggle overlays to compare them.

| Overlay | What it shows |
| --- | --- |
| Blue | Original interface segments exported by Basilisk |
| Green | Surface segments after filtering and joining nearby endpoints |
| Orange | Independent 50% water contour interpolated between cell centres by marching squares, including transitions into solid cells. A bilinear saddle test resolves ambiguous corners. No extrapolation outside the outer cell centres. |
| Red | Cell centres where the reconstructed fill disagrees with the recorded 50% threshold, excluding centres within one cell of the bed and below it |

The mismatch count covers the entire frame, even when zoomed. It cannot detect errors between cell centres, in the excluded bed region or in 3D shading. Agreement with the saved cells alone cannot establish physical accuracy.

## Watch the backwash

Select Beach and press **Run beach flow** for the fast shallow-water model. Scrub between 10 and 17 seconds. Blue arrows show positive depth-averaged velocity, orange arrows show the returning current. The green line follows the first connected 2 mm depth crossing. WG 9 is at x = 5 m. The CSV includes velocity and shore position, with blank elevations at dry gauges. Adjust wave height, period or the slope and release the brush to recompute. Use **Run beach flow** to restart at zero after a preview. Keep the right bank dry, approach normal and lateral relief zero.

Beach mode (swash-v1) uses 800 finite volumes with the same hydrostatic reconstruction and Rusanov flux as the NOAA study. It advances water depth and discharge together at CFL 0.45. The inlet combines an imposed incoming shallow-water characteristic with the outgoing characteristic. A 0.2 mm cutoff immobilizes residual films. Quadratic drag coefficient 0.004 is an uncalibrated assumption. The 3D scene repeats one cross-shore solution across the width. White water is a visual cue from flow compression and fast shallow uprush. Bores approximate broken waves. The model lacks dispersion, curling lips, air and alongshore dynamics. The wavelength field remains a linear generator reference.

Run `node beach/interaction.cjs` to check rest, volume, wetting, recession and opposing currents. Two one-wave pulses six seconds apart give 14.52 mm displacement at x = 4.5 m and 11.90 s versus 27.82 mm for the sum of independent responses. The first pulse alone has offshore velocity near −0.10 m/s there. The difference persists at 400 and 1600 cells but varies with resolution. This demonstrates nonlinear interaction in the model. The new forcing and drag have no laboratory validation yet.

## Try a controlled experiment

1. Choose **Aalborg WC1**, click **Run linear tank** and select WG 11. Pause and click the plot around 12 seconds. Compare the teal calculation with the orange lab band and purple published CFD. Export CSV.
2. Select **Raise** above the section. Click the bar near x = 2 m once with the default 0.020 m stroke. The preview updates and the reference overlays disappear. Click **Run linear tank** again. This always starts at rest. Compare the new trace against the first CSV.
3. **Save case** records the bed, input and mode. **Open case** regenerates the same samples. For the original tank use [WC1.json](WC1.json) and choose Run linear tank. Replay and scrub use 100 Hz sample times. The editor opens on the Surf replay.
4. Select **Reef** for angled waves. Drag to orbit, Shift-drag to pan, scroll to zoom and double-click to reset. The section tracks the centre line. Use **Inspect** to pick the nearest gauge.

## Reproduce

From this folder with Node 24 and optionally Python 3.11 or later, no npm installation is required.

    node verify.js
    node smoke.js
    node train-smoke.js
    python verify_train.py
    python detailed/train_check.py detailed/demo.js
    node beach/run.mjs
    python extract.py
    python vof/tank.py WC1 --out vof/runs/new-WC1

The first command regenerates the three benchmark JSON cases, [per-gauge metrics](metrics.csv), [timings and flat checks](runs.json) and [seven WC1 sections](crest.csv). The second uses headless Windows Edge (override EDGE for another executable) and writes a screenshot and profile under a new temporary folder. The train checks exercise the UI, edited-case HTTP workflow and raw interface diagnostics. The beach command rebuilds the separate [NOAA study](beach/README.md). The extraction command refreshes lab.js from the pinned 78.6 MB archive, downloading if missing. The final command prepares a new offline deck. See [solver setup and constraints](vof/README.md) before attempting execution.

## Case and models

Version 1 JSON uses SI units. X increases shoreward from −2.813 to 12.159 m. The upwave bar toe is x = 0. The 401 equally spaced bed elevations and tide share z = 0 at nominal still water, positive up. Piecewise linear interpolation rounds bar corners over one sample. Reef adds a signed Gaussian centred at (2,0) with e-folding widths 1.5 and 1 m. The generator and 20 gauge positions are fixed by default. Case files may change interior gauges. Water level changes leave terrain fixed. Duration 20 s, output rate 100 Hz, gravity 9.82 m/s². The optional solver field selects preview-v1 (default) or tank-v1. No moving bottom is simulated.

H is trough-to-crest height, T is period, phase is in radians in cos(ωt + phase) at the source. Pair adds 0.052 m at 1 s with zero phase. Sets use a raised cosine over one period at either end of an N-period active window followed by the lull. Other signals ramp over two primary periods. Spectrum uses Hm0 and Tp, 32 JONSWAP bins from 10/16 to 41/16 of peak frequency, γ = 3.3, discrete variance normalization and a seeded 32-bit linear congruential generator. Angle is positive from +x toward +y.

- **Preview** solves finite-depth dispersion by bisection and integrates cross-shore phase and group delay with the trapezoid rule. Alongshore wavenumber stays fixed on each row. Height follows conservation of cross-shore energy flux. Independent rows approximate refraction only for slowly changing terrain. The preview stops at the first H/d = 0.78 limit, dry point or turning point. H is the local wave height for Regular and Sets, the sum of local heights for Pair (a conservative envelope), or local significant height for Spectrum. The marker is a screening estimate. Individual crests can break elsewhere. Flat water beyond the limit is a placeholder. The section and WebGL geometry share time and elevation. Fresnel reflection, bed refraction and absorption are approximate optics. Spectral rows are interpolated for display.
- **Tank** integrates the linear mild-slope system W η_t = −q_x and q_t = −P η_x, with W = cg/c and P = c cg evaluated at the chosen carrier. Eliminating q gives the harmonic mild-slope equation. A staggered leapfrog update uses 800 cells, 5 ms steps, face-averaged P and incoming and outgoing characteristics at the ends. q is a weighted flux. Only on flat bed does division by constant W give physical volume accounting. The tank captures linear reflections but its packet speed is the carrier phase speed. Use the preview for group delay. No breaking closure, drying or nonlinear harmonics. The tank intentionally runs through the estimated threshold for error analysis.
- **NOAA** is a separate conservative shallow-water experiment with a moving front and backwash. Its coordinates and limits are in the beach report.
- **Published Aalborg CFD workflow** uses the experiment's waveFoam inputs because they preserve published forcing, relaxation zones and turbulence settings. Basilisk's geometric VOF is attractive for adaptive grids but would require rebuilding these inputs and a Unix-like compiler toolchain. See [Basilisk installation](https://basilisk.fr/src/INSTALL). The OpenFOAM workflow has yet to be tested locally. The deck generator does not accept arbitrary editor terrain. The original published A traces are comparisons only. The separate [Basilisk case](detailed/README.md) demonstrated overturning in a synthetic slice. Its foam and spray are visual.

## Validation record

[Andersen et al. (2025)](https://doi.org/10.1007/s42452-025-06651-9), Tables 1–3 and [Zenodo 15049542](https://zenodo.org/records/15049542), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The bar rises from −0.300 to −0.147 m between x = 0 and 1.510 m, tops out to 2.514 m and ends at 3.261 m per Table 1. The supplied CFD deck uses a slightly different rear toe at 3.299 m. Use the table for the browser baseline. WC1 and WC3 have H = 24 and 101 mm at 1.5 s. WC4 combines 47 and 52 mm at 1.5 and 1 s. The simulator substitutes linear forcing for the experimental nonlinear paddle. A +0.20 s primary carrier advance was fitted once using the WC1 WG1 crest in the 6–7.5 s window and retained for WC3 and WC4. WG1 WC1 is calibration. No downstream fitting.

Experimental five-repeat means and expanded uncertainty were linearly resampled from 150 to 100 Hz. Published iVoF A keeps the original 100 Hz samples, with missing values blank. WC4 ends at 19.21 s and has missing values before then. Metrics start at the next sample after 3T plus nominal offshore phase travel time and stop before 19 s. The common window can contain transients and reflections. Height is the full window range. Timing is mean signed model minus lab dominant crest lag wrapped by cycle in complete 1.5 s windows (3 s for WC4). Multiple peaks can switch identity. Compare residuals against each reported expanded uncertainty band using the coverage column. A low RMSE alone does not establish agreement.

| Case and gauge | WaveSim RMSE mm | Published iVoF RMSE mm | WaveSim crest lag s |
|---|---:|---:|---:|
| WC1 WG1 tank | 0.66 | 0.78 | +0.008 |
| WC1 WG9 tank | 3.08 | 0.52 | +0.047 |
| WC1 WG11 tank | 3.96 | 0.58 | −0.017 |
| WC1 WG20 tank | 1.56 | 0.79 | −0.043 |
| WC3 WG18 tank | 37.50 | 11.34 | +0.204 |

WC1 WG11 RMS expanded uncertainty was 0.39 mm. RMSE was 3.959, 3.955, 3.956 and 3.955 mm for (cells, ms) of (400,5), (800,5), (800,2.5) and (1600,2.5). Bed sampling and output sampling stayed fixed. Refinement cannot account for the discrepancy. WC4 preview RMSE ranges from 15.47 to 27.65 mm. The paper reports plunging over the horizontal bar for WC3 and WC4. Gauge agreement cannot establish where or when the lip impacts. These are preliminary comparisons with substantial model error.

Flat baseline at 800 cells gave zero rest flux, maximum open volume residual 2.70e−17 m², 23.977 mm height, WG1–2 phase transit 0.42998 s versus 0.43011 s expected, and 0.039% apparent reflection from two-probe harmonic separation over 14–20 s. This estimate includes phase discretization. Regression limits are 1 mm height, 10 ms timing, 3% reflection and 1e−12 m² flat volume drift. Analytical tests cover dispersion inversion, group speed, shoaling, oblique phase, repeatability and spectral variance.

A 20 s WC1 baseline took 33 ms in Node on this host. A separate headless Edge burst of 30 WebGL draws on the RTX 4080 SUPER via ANGLE reported 685 draws/s. This excludes UI and display synchronization. The app reports playback frame rate separately. The separate Basilisk coarse case took 31 seconds for 1.2 simulated seconds.

## License and credits

WaveSim’s original code is licensed under [GNU GPL version 3](LICENSE). Third-party material retains its own terms.

- The bundled [Basilisk](https://basilisk.fr/) source archive contains its license and upstream notices. The [MSYS2](https://repo.msys2.org/msys/x86_64/) index pins the Windows build dependencies. Packages are downloaded separately.
- The Aalborg measurements and published model traces in `lab.js` are adapted from [Andersen et al. (2025)](https://zenodo.org/records/15049542) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See the validation record above for processing details.
- [Beach benchmarks](beach/README.md) use the canonical beach profiles from [Synolakis via NOAA](https://nctr.pmel.noaa.gov/benchmark/Laboratory/Laboratory_CanonicalBathymetry/index.html).
