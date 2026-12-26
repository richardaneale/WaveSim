# WaveSim physics and numerical methods

For a curling crest, use **Surf** with the recorded or locally computed Basilisk case. For depth-averaged backwash, use **Beach flow**. The red marker in the linear preview is a depth-limit estimate. A moving water–air interface in the Surf calculation can overturn independently of that estimate.

## What the Surf solver calculates

[The continuous tank](train.c) solves for velocity $\mathbf u=(u,w)$, pressure $p$ and water volume fraction $f$ in a vertical plane. Here $x$ increases towards shore and $z$ points upwards. Basilisk calls this vertical coordinate `y`. WaveSim's 3D view repeats the slice along the crest. There is no transverse velocity, crest variation or feedback from the rendered spray.

The continuum equations in physical pressure form are

$$
\nabla\cdot\mathbf u=0,\qquad
\partial_t f+\nabla\cdot(f\mathbf u)=0,
$$

$$
\partial_t(\rho\mathbf u)+\nabla\cdot(\rho\mathbf u\otimes\mathbf u)
=-\nabla p+\nabla\cdot(2\mu\mathbf D)+\rho\mathbf g+\sigma\kappa\nabla f,
\qquad \mathbf D=\tfrac12(\nabla\mathbf u+\nabla\mathbf u^T).
$$

The last term represents the interfacial force with signed curvature $\kappa$. Gravity is $(0,-9.82)$ m/s². With $f=1$ in water and $f=0$ in air, [Basilisk's two-phase properties](https://basilisk.fr/src/two-phase-generic.h) interpolate density and dynamic viscosity between the following values.

| Property | Water | Air |
|---|---:|---:|
| Density (kg/m³) | 998.2 | 1.2 |
| Dynamic viscosity (Pa·s) | 0.001 | 0.0000181 |

Surface tension is 0.072 N/m. Both phases are incompressible. The solver includes molecular viscosity and has no explicit turbulence closure. Small-scale dissipation depends on resolution and numerics. Air compression, bubble-size distributions and impact loads are outside the demonstrated capabilities.

### Time stepping and spatial discretisation

The local build uses the [bundled source](basilisk.tar.gz) checked by [run.py](run.py). Upstream links explain the algorithms. For exact reproduction use the archive, as the online source can change.

1. A uniform Cartesian grid covers 14.972 m × 1.8715 m from $x=-2.813$ m. Its bottom is 0.071 m below the lower of zero and the minimum bed elevation. The 401 bed samples define a piecewise linear profile. [Embedded boundaries](https://basilisk.fr/src/embed.h) describe fluid volume and open face fractions in cells intersected by the bed. Apply no slip at the solid surface.
2. [Geometric volume-of-fluid advection](https://basilisk.fr/src/vof.h) transports the interface. A line approximates the water boundary in a partially filled 2D cell. [Momentum-conserving advection](https://basilisk.fr/src/navier-stokes/conserving.h) transports phase momenta with the fraction fluxes. The header sets `stokes = true` to suppress the ordinary second advection path. Inertia remains in the momentum transport.
3. The [centred solver](https://basilisk.fr/src/navier-stokes/centered.h) treats viscosity implicitly and uses a pressure projection to correct face fluxes towards zero divergence. [Reduced gravity](https://basilisk.fr/src/reduced.h) removes the hydrostatic contribution from the pressure variable and applies gravity at the interface relative to still level. The pressure tolerance setting is $10^{-4}$. It does not bound free-surface error.
4. The time step is adaptive with an 8 ms ceiling, a VOF Courant limit of 0.5, a [surface-tension constraint](https://basilisk.fr/src/tension.h) and event scheduling. The 30 Hz output clock samples this solution. Each simulated second can require many more than 30 steps.

### Initial and boundary conditions

The tank starts at rest with a horizontal interface at the specified still level. At the left boundary the imposed normal velocity is uniform over depth. The tangential velocity is zero and $f$ has zero normal gradient. At the top, reduced pressure and auxiliary projection pressure are zero with zero gradient of normal velocity. The right wall reflects flow that reaches it. A run should have open water on the left, headroom above the crest and a dry right bank.

Let $d$ be the initial inlet depth, $T$ the period, $H$ the nominal trough-to-crest height and $\phi$ the phase. Solve $\omega^2=gk\tanh(kd)$ by bisection for $\omega=2\pi/T$, then set $c=\omega/k$. The left column depth estimate is $h=\sum_i f_i c_{s,i}\Delta$, where $c_s$ is the fluid capacity. The boundary rule in `event paddle` is

$$
R(t)=\frac{1-\cos(\pi\min(1,t/T))}{2},\qquad
u_{\rm in}=c\frac{H R(t)\cos(\omega t+\phi)-(h-d)}{\max(h,d/2)}.
$$

The feedback term provides approximate absorption. The wave height delivered at a gauge may differ from the input. Subsequent waves interact with the evolving flow over the entire run.

## From computation to image

| Quantity | Interpretation and limitations |
|---|---|
| Recorded cells | Each cell with positive fluid capacity stores $\mathrm{round}(255 f)$ after clipping $f$ to [0,1]. Solid cells store zero too. A partly obstructed cell may contain water even with its centre below the bed. |
| Raw segments | The solver writes line endpoints and cell velocities for mixed cells with $10^{-6}< f <1-10^{-6}$ when a facet exists. Separate cells can yield endpoints that do not meet. |
| Gauge CSV | Elevation uses the lowest crossing strictly above the interpolated bed, relative to still level. Velocity is the horizontal component in that segment's cell. A missing crossing is blank. Bubbles, detached sheets and nearly vertical segments make this a fragile measure of the crest. |
| Joined surface | [The renderer](view.js) matches nearby endpoints within 0.58 cell widths, closest first, and averages each linked pair. The displayed surface can move slightly relative to the raw segments. |
| Cut face | The renderer interpolates half-full transitions, snaps towards adjacent reconstructed edges within cell-centre bounds, and clips to the bed. A pure 50% contour can differ. Thin features can disappear. |
| White water | Surface shading and ballistic droplets are visual effects. They supply no measured air concentration, turbulence or transported water mass. |

The diagnostic called `mass` in the solver log sums $f\Delta^2$ in cells with positive fluid capacity. Its units are m² per unit span in the sense of a volume divided by width. It counts whole cut cells under the [embedded VOF convention](https://basilisk.fr/src/vof.h). This can differ from a geometric area weighted by $c_s$. A change in this open tank can be physical inflow or outflow. A conservation residual also needs time-integrated water fluxes through all open boundaries. The recorded byte field alone cannot recover them.

## Other experiments

| Mode and implementation | Calculation | Key limitation |
|---|---|---|
| [Preview](../physics.js) | For each component solve finite-depth dispersion, conserve alongshore wavenumber, and integrate phase and group delay. Height scales with inverse square root of the cross-shore group speed. | Stops at dry bed, a turning point or $H/d=0.78$. Pair uses the sum of local heights. Spectrum uses $H_{m0}=4\sqrt{\sum_i h_i^2/8}$ for local component heights $h_i$. The flat surface beyond the cutoff is a placeholder. |
| [Linear tank](../physics.js) | Staggered leapfrog with 800 cells and 5 ms default steps. $(c_g/c)\eta_t=-q_x$ and $q_t=-cc_g\eta_x$ at the chosen carrier. Here $c_g$ is group speed and $q$ a weighted flux. | Single-valued surface, wet bed, linear waves. |
| [Beach flow](../swash.js) | For depth $h$, discharge $q=hu$ and bed $b$, solve $h_t+q_x=0$ and $q_t+(q^2/h+gh^2/2)_x=-ghb_x-0.004u\lvert u\rvert$ in wet regions. Hydrostatic reconstruction, Rusanov flux, semi-implicit drag, 800 cells, Courant target 0.45. | Bores represent broken waves. Dry cutoff 0.2 mm, connected shoreline criterion 2 mm, uncalibrated drag. No air phase or overturning. |
| [Single pulse](plunge.c) | Same two-phase solver family with a prescribed squared hyperbolic secant pulse in a closed 6 m flume. Gravity 9.81 m/s², 2 ms ceiling, tolerance $10^{-5}$, 60 Hz recording. | Different forcing and boundary conditions. The short clip cannot test sustained backwash. |

See the [mesh study and water transport audit](STUDY.md), [wave train evidence](TRAIN.md), [the isolated pulse](README.md), [the separate NOAA comparisons](../beach/README.md) and [research priorities](RESEARCH.md). The published Aalborg iVoF traces in the UI are external reference data. Their agreement with the lab does not validate the local Basilisk case.
