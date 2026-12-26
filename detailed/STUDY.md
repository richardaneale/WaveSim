# Basilisk mesh study

Use **Mesh study** in the main app. **Show Surf results** loads the original reference, even if you have edited the current bed. **Run study on current bed** uses a snapshot of your own settings and requires the [Windows solver](README.md#windows-setup). It runs the three grids in order. Stop retains completed rows. Applying another case or editing the bed clears results for the old case. You can export the table as CSV. Save the case separately to preserve the exact bed samples.

The screen compares 256 × 32, 512 × 64 and 1024 × 128 uniform cells. Their widths are 58.48, 29.24 and 14.62 mm. All run for 20 seconds from rest with the same physical input, gravity, solver settings and 30 Hz observation times. Adaptive solver time steps also change as the grid is refined. This study measures sensitivity to the combined discretisation. A separate time-step study would be required to isolate spatial error.

## Reproduce

From the repository root with Node 24, Python and the installed Windows toolchain, run one of the following commands. Use one active calculation at a time. An uncached high-resolution calculation can take tens of minutes or longer.

    python study.py --output surf-study.json
    python study.py my-case.json --output edited-study.json

The [browser](../study-ui.js) and [command-line runner](../study.py) call the same [measurement code](study.js). The browser reads batches from the local server and the command line reads the same frame format. Completed audited runs reuse a separate cache keyed by the solver build, audit code and case inputs. The first audit of a normal recording needs a fresh solve, because a playback file does not store every flux. The [published results](study-results.js) include unrounded values, sample counts, the return-flow station and transport audit. Use `node detailed/study-test.cjs` to check connectivity, the bundled replay, missing data and tolerance classification without a compiler.

## Measurements

Analyse the raw saved facets and fraction bytes in 2D. Ignore the foam, stitched display lines and spray. Treat a cell as wet when its centre is above the interpolated bed and its recorded fraction is at least 128/255. Starting at the left boundary, visit face-sharing wet neighbours. A diagonal touch alone does not connect a detached sheet. This is a sampled definition of connectivity and can miss films thinner than one cell. The initial shoreline is the first crossing of the still level by the piecewise linear bed.

| Quantity | Operational definition | Screening limit |
|---|---|---:|
| First fold x | From x = −0.5 m to the initial shoreline, find the first frame with exactly three raw intersections at a column centre. Require the lowest one above the bed, air gap greater than 0.7 cell, upper sheet thicker than 0.4 cell and upper horizontal velocity above 0.4 m/s. Require connected wet centres below the first crossing and within the lip, plus a dry centre inside the gap. Choose the most shoreward qualifying column that frame. | 0.05 m |
| First fold time | Timestamp of that frame, quantised to 1/30 s. | 0.067 s |
| Fold velocity | Horizontal velocity of the cell with the uppermost crossing of the chosen fold. It is a local fluid velocity. Determining crest travel speed would require tracking a crest. | 0.15 m/s |
| Wave height | Maximum minus minimum of the lowest recorded water–air crossing above the bed at x = 0 m, from 2T through 20 s. At least two observations are required. | 0.01 m |
| Run-up | Highest bed elevation reached by inlet-connected water relative to still level during the entire run. Require a wet centre within one cell width above the bed. Minimum reported run-up is zero. | 0.02 m |
| Return speed | Largest offshore component of the lowest above-bed interface velocity 0.75 m offshore of the initial shoreline, from 2T through 20 s. This is a surface proxy, sensitive to bubbles. It does not measure mean undertow. | 0.15 m/s |
| Water balance | Largest absolute residual at output times as a percentage of the initial numerical water area. | 0.01% |

These limits are project screening choices. They have no experimental certification. The time threshold is about two output intervals. Other thresholds express the size of changes of interest here. The first fold depends on grid-relative thickness and connectivity. It can occur on different waves if a coarser grid misses an event. Check the actual profiles before interpreting a change as a physical displacement. A fold, jet impact and breaking inception are distinct events.

Each of the first six quantities must pass **both** successive absolute differences to receive a within-limit label. Water balance must pass individually on every grid. Missing events stay blank. The two gauges exclude missing crossings and can sample different times at different resolutions. Check the reported sample counts. Treat results with connected water at the top or right boundary as potentially contaminated. Even agreement on all screens is insufficient to establish convergence to the physical solution. If the limits fail, keep the unresolved label and investigate resolution, time stepping and event identification. Do not treat 1024 as a proven endpoint or extrapolate an oscillating series. See [NASA's guidance on grid convergence](https://www.grc.nasa.gov/www/wind/valid/tutorial/spatconv.html).

## Water transport audit

An open tank gains and loses water through its boundaries. Comparing the final water inventory with its initial value alone would misclassify real transport as an error. The [audited build](../audit_volume.py) instruments private copies of the pinned headers under the local toolchain directory. It adds a serial accumulator for the advective part of the actual geometric VOF update on each directional sweep. It uses the original pressure and advection algorithms. No installed header is edited.

For every active cell and sweep, accumulate the signed difference between entering and leaving water fluxes multiplied by time step and cell width. Fluxes across internal faces cancel. At each saved time evaluate

$$
R(t)=A(t)-A(0)-\sum_{s\le t}\sum_{i\in\mathrm{active}}\Delta t_s\,\Delta_i (F_{i,-}^s-F_{i,+}^s).
$$

Here $A=\sum_{c_s>0}f_i\Delta_i^2$ follows the [embedded VOF convention](https://basilisk.fr/src/vof.h), counting whole active cells even where the bed cuts a cell. The area has units m², equivalent to volume per unit span. The residual includes the effect of the split compression term and finite projection accuracy. The audit cannot rule out equal and opposite local errors. It does not measure geometric volume accuracy in cut cells or turbulent energy dissipation. Different grids have different starting areas. Reconstructing inlet flux from 30 Hz playback alone proved unreliable and is excluded from the checks.

## Reference case

Surf has an inlet depth of 0.50 m, nominal wave height 0.30 m, period 2.20 s and initial shoreline at x = 3.725 m. Its return-flow station is x = 2.975 m. The [full methods](METHODS.md) describe the generator and bed.

**The Surf measurements remain sensitive to resolution.** All six wave quantities exceed their screening limits on at least one refinement. Only the water balance passes on all grids.

| Measurement | 256 | 512 | 1024 |
|---|---:|---:|---:|
| First connected fold x (m) | 3.357 | 3.284 | 0.557 |
| First connected fold time (s) | 4.767 | 4.667 | 3.500 |
| Fold velocity (m/s) | 2.459 | 2.632 | 2.542 |
| Wave height (m) | 0.339 | 0.299 | 0.436 |
| Peak run-up (m) | 0.128 | 0.173 | 0.391 |
| Peak return speed (m/s) | 2.392 | 2.745 | 1.713 |
| Peak balance residual (%) | 0.000349 | 0.000138 | 0.000339 |
| Height samples out of 469 | 466 | 461 | 467 |
| Velocity samples out of 469 | 462 | 466 | 468 |

All three runs saved 601 frames. No connected water reached the top or right boundary. The 1024-cell recording took about 70 minutes on the test machine with another calculation running for most of that time.

**Why does the first fold move so far?** At frame 105 (3.5 s), the fine grid detects a 1.56-cell air gap under a 1.94-cell sheet at x = 0.557 m. That sheet is about 28 mm thick, less than one 512-grid cell. Qualifying columns appear in frames 105–108, then disappear until frame 116. At frame 141 (4.7 s) the fine grid also has a much thicker overhang near the beach at x = 3.277 m, about 11 cells thick. These observations come from applying the column test at each frame without stopping after the first detection. The 2.73 m difference between first detections cannot establish a 2.73 m shift in where the main wave crashes. Compare the same crest and its impact across grids before interpreting breaking location.

Read the [research assessment](RESEARCH.md) for what to test before changing the turbulence treatment or adopting an adaptive grid.
