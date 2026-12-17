# Published two-phase tank

This is a separate, offline route for the fixed Aalborg cases. WaveSim prepares the original dictionaries and runs the authors' sequence in serial, omitting decomposition and MPI. It does not execute downloaded shell scripts. The solver executable in their run.sh is waveFoam despite the interFoam entry in controlDict. This VOF method permits overhangs. It does not assume a geometric PLIC reconstruction.

## Setup

Use Python 3.11+ and [Andersen et al. data](https://zenodo.org/records/15049542) saved as data/a.zip or specify --archive. The SHA256 check pins the release. From the repository root, generate an isolated case on Windows or Linux with

    python vof/tank.py WC1 --out vof/runs/calibration

To compute, use a Linux filesystem with OpenCFD OpenFOAM v2206 and a matching waves2Foam build. The [official release and platform list](https://www.openfoam.com/news/main-news/openfoam-v2206) documents GPL licensing and Ubuntu 22.04 packages. See [OpenCFD sources](https://dl.openfoam.com/source/v2206/) and [setup](https://www.openfoam.com/current-release). Source the v2206 etc/bashrc, install GNU Scientific Library development files, then build the matching toolbox with ./Allwmake following its [upstream instructions](https://svn.code.sf.net/p/openfoam-extend/svn/trunk/Breeder_1.6/other/waves2Foam/README). Verify waveFoam and associated utilities are on PATH. The [paper](https://doi.org/10.1007/s42452-025-06651-9) identifies the OpenFOAM release. The precise compatible toolbox revision is unresolved. Neither package is redistributed here. This workstation lacks WSL and the solver, so deck preparation and a synthetic log parser check were exercised, with no solver timing or physical validation claimed. Ubuntu under WSL2 is a candidate for testing. Expect CPU and disk costs, with no GPU acceleration assumed.

    python3 vof/tank.py WC1 --out ~/wc1-smoke --end 0.2 --run
    python3 vof/tank.py WC1 --out ~/wc1 --run
    python3 vof/tank.py WC1 --out ~/wc1-step --dt 0.001 --run
    python3 vof/tank.py WC1 --out ~/wc1-fine --dt 0.001 --fref 3 --run

Each output path must be new. Compare adaptive time steps actually achieved before attributing changes to the step ceiling. WC1 defaults to fref 2 and a 0.01 s ceiling. WC3 and WC4 select the published plunging and two-frequency dictionaries. The source runs from -2.39 to 0 m and the absorber from 14.972 to 19.752 m. Positive y is up, g is 9.82 m/s squared in the supplied deck. Water and air densities are 1000 and 1 kg/m3. Surface tension is off. The supplied turbulence model is ShihQuadraticKE.

Inspect run.json, log.checkMesh, log.waveFoam, the WGset1 output for the twenty gauges, WGset2 for the spatial array and tank.foam in ParaView for alpha.water. Before overturning compare a single alpha=0.5 crossing against the gauges. Preserve all crossings during overturning and report the upper edge of the bed-connected water column separately from spray. The toolbox surfaceElevation signal requires verification against this definition before interpreting post-break levels. No conversion to the editor or validation of plunging geometry is implemented here.

diagnostics.csv captures matching log reports, potentially several per step. A deltaT report preceding a time header is attached to the previous time as an outgoing step. The domain water fraction includes relaxation-zone effects. An open-system conservation test requires integrated boundary and relaxation contributions. Solver continuity reports alone cannot establish local transport divergence, jet resolution, shoreline accuracy or conservation.

