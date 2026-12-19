# Breaking-wave research and engineering decisions

**Keep the current two-phase case as the reference.** Establish how sensitive measured quantities are to mesh spacing, time step and forcing before comparing a turbulence closure against experimental data. A convincing white-water effect gives no evidence about the energy lost in breaking.

This is a focused literature review and an implementation assessment of [WaveSim's continuous tank](train.c). The proposed turbulence and adaptive-grid experiments remain research work.

## Which event marks breaking?

Separate three events when following a crest.

- **Breaking inception.** [Derakhti et al. (2020)](https://doi.org/10.1029/2019JC015886) studied a crest-based energy-flux criterion over varying depths. At the surface it compares local fluid speed at the crest to the speed of that crest. They found a threshold near 0.85 for crest-instability cases, with limitations for surging waves that destabilise at the toe. Testing this in WaveSim would require tracking a consistent crest, interpolating surface velocity and quantifying differentiation error. The linear inlet phase speed and a gauge's lowest crossing cannot substitute for those measurements.
- **Visible overturning.** The [existing diagnostic](train_check.py) searches for three intersections and a forward-moving upper layer. A droplet above water can satisfy that test. Compare with the raw fraction field and inspect connectivity to the parent crest in adjacent frames.
- **Jet impact.** Track first contact between the previously separated jet and the receiving water or solid bed. Report which contact occurred. Once the pocket narrows below the mesh spacing, a topology change can be numerical.

These events can occur at different positions and times. Follow the same definition on every grid, preserve missing events and publish per-wave observations. Analyse the 2D output before endpoint stitching. Display-only droplets, foam and the extruded 3D surface cannot supply these metrics.

## Turbulence and validation

| Evidence | Consequence for WaveSim |
|---|---|
| [Ting and Kirby, laboratory observations of undertow and turbulence](https://www.sciencedirect.com/science/article/pii/0378383994900264) and [their strong plunging breaker study](https://bpb-us-w2.wpmucdn.com/sites.udel.edu/dist/0/7241/files/2018/03/CACR-94-21-vypvqd.pdf) show that the transport and persistence of turbulence depend on breaker type. | Reproduce both spilling and plunging cases. Check how much turbulence survives until the next wave. A match to surface elevation alone leaves the return flow poorly constrained. |
| [Larsen and Fuhrman (2018)](https://doi.org/10.1017/jfm.2018.577) show that common Reynolds-averaged Navier–Stokes (RANS) closures can generate excessive turbulent viscosity in nearly irrotational waves. They test stabilised alternatives. | For phase-averaged undertow and wave-height decay, compare a stabilised two-equation closure against the baseline. Require a nonbreaking control. Excess damping before the beach would undermine an apparently improved breaking location. |
| [Christensen, large eddy simulation of spilling and plunging breakers](https://www.sciencedirect.com/science/article/pii/S0378383905001705) treats unresolved turbulent motion in a beach setting. [Mostert, Popinet and Deike (2022)](https://doi.org/10.1017/jfm.2022.330) use adaptive 2D and 3D Basilisk calculations to investigate deep-water breaking and the transition to turbulence. | A genuinely 3D large eddy simulation (LES) is a candidate for along-crest vortices. The deep-water study informs numerical design. Its geometry and forcing differ from Surf. Refining a 2D slice cannot produce a spanwise instability. |
| [Deike, Melville and Popinet (2016)](https://www.cambridge.org/core/journals/journal-of-fluid-mechanics/article/abs/air-entrainment-and-bubble-statistics-in-breaking-waves/1AC931D20490FDBE06EDEB2DEE5B19D2) resolve scales relevant to surface tension and turbulent bubble breakup in 3D. | The default 29.24 mm grid spacing exceeds the approximately 2.7 mm capillary length from the [material settings](METHODS.md), computed as $\sqrt{\sigma/[(\rho_w-\rho_a)g]}$. Even 1024 cells give 14.62 mm. Do not use the displayed spray to estimate bubble populations. |

### Proposed validation sequence

1. **Control the input.** Reproduce the measured still level, geometry, period and incident wave. Measure upstream phase, height and reflection in a nonbreaking control. [Andersen et al. (2025)](https://doi.org/10.1007/s42452-025-06651-9) and the [archived cases](https://zenodo.org/records/15049542) provide a bar benchmark. Their forcing and bed must be matched separately from Surf. The WC1 gauge used to set the browser baseline's phase is a calibration point.
2. **Test numerical sensitivity.** Fix the observation window and physical coordinates. Compare changes in gauge elevation, event timing, run-up and return velocity against declared tolerances and experimental uncertainty. Repeat with a smaller step limit and confirm that actual steps decrease. Refine the output clock if a 1/30 s interval masks timing changes. Apply [NASA's grid-convergence guidance](https://www.grc.nasa.gov/www/wind/valid/tutorial/spatconv.html) to quantities exhibiting an asymptotic trend. Avoid extrapolation across missing events, changing breaker types or oscillatory differences.
3. **Add measurements before a closure.** Save subsurface velocity profiles, boundary water fluxes and dissipation diagnostics. The current interface records cannot recover them. Phase-average repeated cycles after startup, compare mean return current and wave height at multiple stations, and separate coherent waves from fluctuations. Report the number of cycles and missing transverse component in 2D. Laboratory turbulent kinetic energy and an uncorrected two-component estimate are different quantities.
4. **Compare like for like.** Hold forcing, bathymetry, mesh, time stepping and gauges fixed. Compare baseline and candidate closure on both breaker types. Document inlet turbulence, wall and interface treatments and constants. Reserve a separate case for validation. Reject a change if its apparent gain vanishes on refinement, causes upstream damping or worsens water-budget error beyond the study tolerance.

## Higher resolution and adaptive refinement

The production solver uses uniform square cells. Multigrid accelerates equation solves on that mesh. Adaptive mesh refinement (AMR) would change local cell size during the run.

| Horizontal × vertical | Cell width | Cells | One dense 8-bit fraction frame |
|---|---:|---:|---:|
| 256 × 32 | 58.48 mm | 8,192 | 8 KiB |
| 512 × 64 | 29.24 mm | 32,768 | 32 KiB |
| 1024 × 128 | 14.62 mm | 131,072 | 128 KiB |
| 2048 × 256 | 7.31 mm | 524,288 | 512 KiB |
| 4096 × 512 | 3.66 mm | 2,097,152 | 2 MiB |

The last two grids are outside the production selector. Each doubling quadruples the cell count. At fixed velocity a Courant-limited run may need twice as many steps. That gives roughly eight times the cell updates before pressure iterations, output and cache effects. If [capillary stability](https://basilisk.fr/src/tension.h) controls the step, its limit scales as $\Delta_{\min}^{3/2}$. Even a small fine patch can constrain the whole simulation. The frame column omits velocity, pressure, multigrid storage, segments and rendering caches. The recording compresses repeated bytes.

**Compatibility finding.** In the [pinned archive](basilisk.tar.gz), only [grid/multigrid.h](https://basilisk.fr/src/grid/multigrid.h) defines the `dimensions(nx=8,ny=1)` function used by Surf. The quadtree header selects [grid/tree.h](https://basilisk.fr/src/grid/tree.h), which initialises one root cell. Substituting the header alone would lose the rectangular domain setup. Output array offsets use each cell's own width. On multiple levels those indices would collide. The production array has space for at most 1024 × 128 samples.

### Measured cost and spatial sizing

Run `python detailed/grid_probe.py` on a configured Windows machine. It compiles an isolated copy of the uniform case with a larger output array. On the test machine the first 0.2 simulated seconds took 1.266 s at 512 cells, 4.209 s at 1024 and 14.653 s at 2048. Each used 38 steps and returned seven complete frames. The timing includes launching and reading the solver, excludes compilation and was measured once with another calculation running. These are startup costs only. Breaking has much smaller time steps, so multiplying by 100 would be misleading.

Run `node detailed/adaptive-sizing.cjs` to test a two-level layout on all 601 frames of the 512-cell replay. Keep fine cells around partial water fractions, jumps of at least 128 byte levels between neighbours and bed-adjacent cells. Expand those regions by a square margin and merge every remaining aligned 2 × 2 block into one cell. Compare each block average with every original byte.

| Fine margin | Average active cells | Maximum | Mean reduction from 32,768 |
|---|---:|---:|---:|
| 1 cell | 11,100 | 11,270 | 66.1% |
| 3 cells | 13,172 | 13,460 | 59.8% |
| 5 cells | 15,112 | 15,551 | 53.9% |

Every merged block contained identical recorded water fractions. Velocity and pressure can still vary strongly within those blocks. This offline sizing exercise does not advance the equations, test a moving mesh or measure solver acceleration. It supports trying adaptive refinement in an isolated experiment while retaining uniform grids for the reference.

### Prototype and acceptance plan

1. For higher uniform meshes, size the field from checked dimensions. Keep the 8:1 domain and exact 401-point bed interpolant. Finer cells cannot recover seabed features absent from the input.
2. In an isolated quadtree case, test a square parent domain with the upper seven eighths masked at the physical tank roof. Verify the pressure outlet on the new internal boundary, generator height, [embedded bed](https://basilisk.fr/src/embed.h) and physical spacing on a fixed-level tree. Compare with the rectangular reference before introducing adaptation. Masking and boundary interaction need a working test.
3. Use [wavelet refinement](https://basilisk.fr/src/grid/tree-common.h) on water fraction, both velocity components and bed geometry. Keep a fine buffer around the advancing lip, air pocket, wetting front and cut cells. Start with a finest level matching the uniform reference and halve each error tolerance in successive tests. Track thin sheets through changes in resolution. Verify transferred water and total momentum after every mesh change. [Basilisk's momentum transfer](https://basilisk.fr/src/navier-stokes/conserving.h) does not guarantee conservation separately for each phase.
4. Record leaf coordinates, spacing, fluid capacity and water fraction. For browser compatibility project conservatively onto a declared uniform display grid using area overlaps. Distinguish resampled cells from raw solver cells and check area before byte quantisation.
5. Compare wall time, active cells, minimum time step, peak memory, flux residuals and wave quantities against the same uniform case. Adopt AMR only if it lowers measured cost at matched accuracy. A count of candidate cells or tiles by itself cannot establish a speed-up.
