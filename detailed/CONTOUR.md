# Can one contour drive both the wave surface and the cut face?

**Keep the current reconstruction and use the 50% contour as an independent overlay.** The single-contour trial preserved the recorded air pocket and avoided the old bed slits. It also shifted the surface farther from the recorded solver segments and sometimes changed how many sheets of water appeared in a column.

Run `node detailed/contour-study.cjs` from the repository root with Node 24. The test uses the bundled 512 × 64 Surf recording, takes about two minutes on the test machine and requires no compiler or network. It does not modify the recording or the 3D view.

## Experiment

- The reference is the [current cut face](view.js). It interpolates the saved water fractions vertically and horizontally, snaps nearby transitions to stitched interface segments within limits, and clips the result to the bed.
- The candidate uses the [same marching squares routine as the overlay](../contour.js). It interpolates the 127.5 threshold between byte samples at cell centres. The contour includes the transition to solid cells, which Basilisk exports as zero here. The same segments define the outline and the filled region.
- At three equally spaced scanlines per cell, intersect the candidate edges, sort crossings by height, pair them from the bottom and clip each wet interval to the bed. Half-open edge bounds count a shared vertex once. The test uses cell coordinates for numerical consistency and extends the outermost columns to the tank edges. The top and bottom sample rows must be dry. A run with wet outer rows would need explicit boundary closure.
- Compare both fills with the recorded water threshold at centres more than one cell above the bed. Check air pockets and bed contact separately. For surface displacement, compare upper edges only where one raw interface segment crosses a column centre more than one cell above the bed and both fills give one wet interval.

## Results

| Check | Single contour | Current reconstruction |
|---|---:|---:|
| Misclassified centres out of 12,491,184 | 0 | 0 |
| Bed gaps over 1 mm at frame 596, from the inlet to x = 3.5 m, 648 samples | 0 | 0 |
| Air pocket at frame 144, x = 3.5764 m | 55.51 mm | 56.11 mm |
| Mean absolute deviation from raw segment heights, 125,298 samples | 1.613 mm | 0.167 mm |

The wet interval counts differed on 1,219 of 923,136 scanlines (0.13%) across 379 of 601 frames. Summed over those scanlines, the candidate had 700 fewer intervals in some locations and 519 more elsewhere. These counts include near-bed and thin features. They are differences between methods, not individually confirmed defects.

The existing method uses the same segments as its height reference, giving it a built-in advantage on that measure. Centre agreement is also expected for contours built from those samples. Neither check measures agreement with nature.

## Thin-sheet limit

The synthetic test puts 0.8 cell heights of water above a dry region. Concentrating it in one row with byte value 204 gives a 0.75-cell-thick contour. Splitting the same amount evenly over two rows with byte values 102 and 102 gives no contour. Neither row reaches 50%. The current cut also uses a 50% threshold, so changing the stitching alone cannot recover every thin sheet.

This trial evaluates cross-sectional geometry. It does not test a replacement GPU mesh, camera-dependent seams or the scientific accuracy of the solver. Before switching, inspect detached sheets in the 2D overlays and repeat the experiment for an edited beach and finer mesh. A minimum-thickness filter could erase real air pockets.
