# Canonical beach · shallow water v1

Run `node beach/run.mjs` from the project root (tested on Node 24). The script runs a still-water regression and eight simulations. Open [comparison.svg](comparison.svg) to see every measured profile. [results.json](results.json) contains steps, maximum time step in seconds, wall time, peak velocity, volume error and the per-profile fit. [profiles.csv](profiles.csv) aligns lab and simulation at each sample. [shore.csv](shore.csv) tracks the front every 0.1 dimensionless time unit.

## Experiment and conventions

[NOAA / Synolakis, canonical beach](https://nctr.pmel.noaa.gov/benchmark/Laboratory/Laboratory_CanonicalBathymetry/index.html) provides spatial snapshots. Both Excel sheets are transcribed to noaa.json. The filename 0.03 corresponds to **0.3** according to Figure 3 and the worksheet name. The headings give the actual times. To refresh in a Python environment with xlrd 2.0.2 and curl.exe, run `python beach/fetch.py`. SHA-256 checks protect against silent input changes.

This standalone experiment follows NOAA coordinates. X = x/d increases offshore from the still shoreline. Elevation is positive up from still water, bed/d = max(−1, −X/19.85), t* = t√(g/d). Use d = 1 m as the reference scale for normalized data, g = 9.81 m/s². Reflecting boundaries at −20 and 100 m extend the domain around the initial pulse. No active paddle. For A = H/d, γ = √(3A/4), initialize η/d = A sech²[γ(X−19.85)−acosh(√20)] and u = −√(gd(1+A)) η/(d+η). The latter is an assumed traveling-wave velocity extended onto the slope.

First-order finite volumes use Rusanov flux, [hydrostatic reconstruction](https://www.math.ntnu.no/conservation/2003/044.html) and forward Euler, clipping CFL steps at sample times. Keep water mass and zero momentum at depths ≤ 1 mm. Interpolate the first 1 mm depth crossing from land to estimate front elevation on the bed. This cutoff shifts even the rest position slightly. A thinner mobile film in early trials caused excessive uphill travel. The choice affects peak run-up. No bottom friction, frequency dispersion, lip or air dynamics. A bore approximates broken flow.

## Results and limits

| H/d | Peak R/d at Δx 0.10 / 0.05 / 0.025 m, CFL 0.45 | At 0.05 m, CFL 0.225 | Finest peak t* |
|---|---|---|---|
| 0.0185 | 0.0716 / 0.0763 / 0.0796 | 0.0758 | 57.3 |
| 0.3 | 0.6051 / 0.6620 / 0.6946 | 0.6408 | 50.9 |

Stationary water retained zero velocity. Sampled volume drift stayed below 1.3 × 10⁻¹² m² per unit width. Runtime assertions guard nonnegative depth, volume drift below 10⁻⁹ m² and rest speed below 10⁻¹⁰ m/s. These are numerical regression limits.

On the finest mesh, elevation RMSE/d spans 0.00217–0.00532 for A = 0.0185 and 0.00980–0.06359 for A = 0.3. Interpolate depth onto each experimental position with no time shift. Omit model-dry points from elevation RMSE and show their absence in the CSV and plot counts (9 of 313 and 3 of 299 respectively). At t* = 30 for A = 0.3 the predicted front is X = −6.85 and the furthest inland sample is −6.14. A sample limit only approximates shoreline location.

These sheets give neither continuous gauge histories nor a certified peak run-up or measurement uncertainty. In the breaking case the predicted maximum is well beyond the last observation at t* = 30. Peak run-up remains sensitive to mesh, thin films and missing friction. Treat these as preliminary comparisons without a validation pass threshold.
