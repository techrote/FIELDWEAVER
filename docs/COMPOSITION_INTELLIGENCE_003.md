# Composition Intelligence Renaissance 003

**Experimental / Draft / HOLD. No merge or artistic admission is authorized.**

This mission builds on PR #99 at `a5a6a70354a4165478190845a7ca1e221bb86b1d`,
whose current source already contains experimental v1/v2, thirteen originals,
palette automation and later qualification work. Main remains
`4ff38af0e1c3f30cbbfce2bbdf3a8133a7132b29`. The donor branch and all historical
source, recipe, image and receipt bytes are retained. The owner explicitly
requested this successor, so the donor is an intentional unmerged dependency;
the ordinary AGENTS issue merge instruction does not authorize a merge here.

## Architecture

The new `src/experimental/composition-intelligence/` instrument has an explicit
v3 finite-plate model. Environmental memory and agent state are simulation
truth. An ordered, bounded Q8 stroke journal is the rendering input. Raster
resolution, tile shape, preview cadence, browser timing and camera choices
never select simulation truth. v1/v2 and historical recipes are not silently
interpreted as v3.

The three specialist scopes are deterministic dynamics, composition development
and authored works, and the ordinary authoring interface. The supervising
integration scope owns the raster/export contract, independent qualification,
legacy preservation, recoverable publication and delivery.

## Raster and scale contract

`fw-intelligence-capsule-raster-v1` is a separate experimental raster version,
not FW-012 equivalence. Each stroke has Q8 world endpoints and diameter, RGB,
alpha and `over`/`erase`. Geometry is mapped to output Q8 with half-up rounding
(ties toward positive infinity); doubled coordinates retain half-diameters.
Closed capsule coverage is exact integer arithmetic, using a BigInt fallback
when an intermediate product would exceed JavaScript's safe integer range.
Over composites against the preceding pixel with integer half-up source-over;
erase composites toward the authored background. Journal order is preserved.

One complete globally coupled simulation feeds every tile. A stable spatial
index reduces irrelevant stroke visits; independent tiles do **not** simulate
independent populations. Alternate raster tile layouts must produce identical
decoded pixels. `createRaster()` incrementally appends the same journal for
native previews; it does not change canonical state.

Output supports up to 8192 pixels per axis, 33,554,432 assembled pixels and 64×
magnification, with matching crop/output aspect ratio. Tile iteration supports
larger area within the axis bounds without a whole-image allocation. Geometry,
index references and coverage work have explicit refusal budgets. The PNG
encoder writes deterministic stored-DEFLATE RGBA8 in one final allocation;
the decoded pixel hash is the image identity. Smaller archival compression may
change packaging bytes, never pixels.

## Baseline and checkpoint evidence

`docs/evidence/composition-003/donor-benchmark.json` records actual source-exact
donor capacity/scale trials. Its capacity changes alter the simulation and are
not equivalent-work comparisons. The initial full suite overlapped this timing
on a shared Linux cloud host, so no hardware performance generalization is made.
The fifteen donor experimental tests pass locally. The first unrestricted full
suite exited without a complete test summary; bounded-concurrency re-execution
is required before a whole-suite claim.

The initial renderer independently passes capsule-oracle, ordered erasure,
subpixel and plate-boundary, nondivisible tile seam, crop, incremental preview,
PNG inflate/CRC, asynchronous cancellation, 4096-square output and resource
refusal checks. Source implementation, studio, evolved works and the final
qualification campaign are being integrated; this checkpoint is recoverable
engineering work, not completion evidence.

## Admission boundaries

Physical Windows Firefox/TITAN RTX interaction and owner aesthetic selection
remain separate from Linux source, browser and numerical qualification. Any
remaining performance or capacity limits will be reported with the final
gallery and evaluator. No accepted exhibition authority, Infinite Plate
semantics or historical receipt identities are changed by this experiment.
