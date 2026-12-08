# Composition Intelligence Renaissance 003

**Experimental / Draft / HOLD. No merge, canonical promotion or artistic admission.**

This successor is an integrated offline instrument, an authored portfolio and a reproducible qualification campaign. It builds on donor PR #99 at `a5a6a70354a4165478190845a7ca1e221bb86b1d`. That donor already contains experimental v1/v2, thirteen originals and palette automation. The new model is explicitly `fw-composition-intelligence-v3`; it does not reinterpret any earlier recipe.

Open **`intelligence-evaluator.html`** directly in Firefox or Chromium, or serve the checkout and open **`intelligence.html`**. The ordinary application navigation links this instrument, the preceding workshop and the exhibition. See the [owner guide](COMPOSITION_INTELLIGENCE_STUDIO.md), [engine contract](COMPOSITION_INTELLIGENCE_ENGINE.md), [actual artwork review](../gallery/experimental/composition-003/review.html) and [individual artistic assessments](../gallery/experimental/composition-003/README.md).

## What the instrument changes

The generative model couples ordered hierarchical vector fields to persistent environmental memory and differentiated agents. An agent can follow or avoid previous trails, seek or consume nutrients, reinforce a population, avoid foreign activity, deposit or erode sediment, branch within a generation budget, reconnect with a different root, age into another material, or starve. Field support can be rectangular, elliptical or painted; a child inherits its ancestors' support and weight. Ordered add, mix and rotate operations, population filters and spatial scale make field hierarchy consequential.

The seven environmental channels are trail, nutrient, sediment and four population memories. Their integer diffusion, decay, replenishment and erosion persist between ticks. Closed boundaries prevent accidental wrapping. Recent trail anchors support bounded neighbourhood reconnection rather than an all-agent pair search. The geological and botanical modes are artistic generative formulations; they are not claims of calibrated geological or biological simulation.

Composition development works on structural decisions. The author can lock fields, materials and emitters, set mutation ranges, constrain a region, specify whole-plate negative space and edge occupancy, and name local density regions. Mutations address structure, flow, ecology, rhythm, palette or a selected region. Multi-parent inheritance preserves parent identities and remaps field ancestry. Ineffective edits, exhausted capacity and invalid scoped palette sharing refuse explicitly.

Spatial descriptors support comparison: occupancy, negative space, local density, centroid, spread, orientation, directional coherence, symmetry and region occupancy. Diversity selection retains a representative and spatially different candidates while preserving rejected alternatives and their reasons. None of these numbers is a beauty score. A regional edit constrains eligible source/parameter changes; globally coupled motion can carry its consequences beyond that region.

## State, rendering and compatibility

The architecture separates three responsibilities:

| Responsibility | Authoritative inputs and result |
| --- | --- |
| Simulation | Explicit seed, normalized v3 recipe, stable iteration, exact integer commands, agents and environmental memory |
| Ordered journal | Bounded Q8 world-space marks, preserving alpha/erasure order and every globally simulated interaction |
| Raster/export | Explicit crop, dimensions and tile layout applied to one complete journal; output never chooses simulation truth |

The source-only `stateReceipt()` binds recipe, tick, agents, environment, journal and counters without requiring a native raster. The full `receipt()` additionally binds native RGBA and spatial descriptors. Timings, display cadence and transient allocation estimates never enter these identities.

The new raster version is `fw-intelligence-capsule-raster-v1`, separate from historical FW-012. It maps Q8 geometry with half-up rounding, uses exact closed-capsule coverage and integer compositing, and falls back to BigInt when required for safe products. Tile indexing preserves the original order of marks. Tiles consume the same global simulation; they do not create independent populations. Alternate tile layouts must reproduce the same decoded pixels.

The live plate displays the exact v3 CPU raster at native world resolution, scaled for presentation. Guides, diagnostic heatmaps and smaller candidate thumbnails are presentation layers. They are excluded from export. No GPU-accelerated v3 rendering or equality with a historical renderer is claimed.

Direct import of historical or experimental v1/v2 recipes refuses. Explicit re-authoring is possible, but changing a version label cannot establish equivalence. All 314 donor paths outside `README.md`, `RAG.md` and `index.html` retain identical Git blobs; those three permitted changes add documentation and navigation. The preservation script enforces that boundary. Existing exhibition, canonical export, Infinite Plate and historical receipt tests remain in the normal CI campaign.

## Ordinary authoring workflow

Choose one of the authored systems, load it, and play or seek to an exact tick. The Fields, Materials, Emitters and Memory tabs expose the underlying controls, including hierarchy, painted masks, population response, lifecycle, environment and agent/journal capacities. Pointer strokes and keyboard brush operations create canonical signed paint inputs.

Recipe edits validate transactionally and replay to the chosen tick. The inspector displays base recipe values; earlier timeline commands can override those values at the current tick. Use Record at current tick for an intervention after such an override. Numeric ramps compile into explicit integer commands and reject overlaps rather than introducing floating-point interpolation ambiguity.

Save recipe exports the editable simulation. Save workspace also preserves the tick, author constraints and up to four pinned parent recipes. Backward seeking replays from the initial state; it trades instantaneous seeking for a small, reproducible persistence format. Undo/redo and asynchronous generation guards prevent superseded replay or file-read work from overwriting later author intent.

Render a candidate family at a common tick, inspect actual images and diagnostics, highlight diverse survivors, and develop a chosen child. A/B comparison and multi-parent recombination are ordinary interface operations. Failed candidates remain visibly reported.

Export controls expose crop, exact output aspect ratio, dimensions and tile size. Export is cooperative and cancellable during preparation, tile rendering and PNG packaging. A simulation journal snapshot fixes both the journal object and endpoint, including when an export yields while another operation advances and seeks the runner. No incomplete PNG is downloaded.

## Actual portfolio and retained development

The committed gallery contains **24 original works across six families, 55 rendered recipes, 99 PNGs and eight 1920 × 1440 selected exports**. The selected full-resolution works are 01, 05, 09, 13, 14, 17, 19 and 22. The archive includes native images, intermediate time states, exact receipts, editable recipes, descriptors, source digests and export provenance.

The development evidence includes eighteen actual mutation siblings in three families, four preceding weak studies, a five-recipe Afterimage chain with rendered stages, one three-parent confluence and four environmental-response ablations. Recipe development and time advancing inside a recipe are presented separately. Six labelled contact/comparison sheets and the offline review make these relationships visible.

Independent parent and specialist reviews particularly favored Sedimentary Parliament (09), Escapement of the Long Season (14), The Ocean Keeps Its Margins (19), Four Incompatible Clocks (21), The Grammar of Empty Centres (22) and Unresolved Boundaries (23). These are editorial judgements, not automatic admissions. The earlier Courtyard, Lichen, Alluvial and Current studies were developed for specific visible weaknesses and retained as exact parents. Alluvial Memory and Estuary still have less resolved confluences; Afterimage remains an open palimpsest. Edge-reaching forms and print-scale thin lines require owner review.

The ablations hold seeds, sources, lifetime and capacities constant while disabling a group of feedback responses. They show consequential changes in canopy width, strata folding, downstream separation and negotiated boundaries. Multiple coupled mechanisms are removed together, so they establish a grouped effect rather than isolating one coefficient. A denser result is not automatically preferable.

The archive preserves the source SHA that actually produced each image. Later allocation and iterator corrections are associated with it through independent full-receipt replay evidence; the original source binding is never silently relabelled.

## Qualification and reproducibility

The focused numerical suite contains 48 tests: 19 engine, 10 raster/export, 12 composition/evolution and 7 authoring/standalone tests. They exercise repeat and batch determinism, exact JSON reopening and seeking, copy isolation, malformed/excessive input refusal, timeline transitions, lineage and inheritance, generation/capacity saturation, whole-tick journal refusal, closed spatial boundaries, 4096-tick resource stability, sparse paint equivalence and asynchronous journal races.

Raster qualification includes an independent BigInt per-pixel capsule oracle, ordered erasure, subpixel crops, nondivisible seams, incremental equivalence, an actual 4096-square output, independent PNG inflate/CRC, cancellation and preallocation limits. The tile-count test refuses pathological tiny-tile indexing before consuming the journal.

`qualify-intelligence-gallery.mjs` separately decodes RGB/RGBA PNGs, checks every chunk CRC, verifies file and decoded identities, reconciles recipes/receipts/manifests, and resolves editable lineage parents. Its replay mode launches one bounded process per work, compares every archived full receipt, reopens and seeks every recipe, and renders selected full outputs with different 257 × 193 tiles. Its comparison mode checks an independently regenerated complete portfolio.

Real Chrome and Firefox CI covers both direct offline file launch and served modules: pointer and keyboard painting/erasing, hierarchy refusal and remapping, lifecycle/environment authoring, exact commands/ramps, cancellation, mutations, diverse selection, recombination, A/B comparison, save/reopen and downloaded PNG/provenance verification. The final campaign additionally runs a complete authored Ocean work at 640 × 480 through tick 360, checks backward replay against Node and captures the actual interface. Browser evidence records the real viewport; Firefox may impose a minimum wider than the requested narrow window.

A first integrated campaign at `e30de5d391655b0906a9a294d9aa8f27aedddda3` passed all five dedicated jobs and all four historical CI jobs: [v3 run](https://github.com/techrote/FIELDWEAVER/actions/runs/48122880425), [historical run](https://github.com/techrote/FIELDWEAVER/actions/runs/48122880162). Subsequent fixes and the archived gallery are rerun by the same workflows. The Draft PR records the final checked commit and run identities; results from an earlier checkpoint are not presented as final-source evidence.

Useful commands from a complete checkout:

```sh
node scripts/qualify-intelligence-preservation.mjs
node --max-old-space-size=512 --test --test-concurrency=1 tests/composition-intelligence*.test.mjs
node scripts/build-intelligence-evaluator.mjs
node --max-old-space-size=512 scripts/qualify-intelligence-gallery.mjs gallery/experimental/composition-003 --replay --out=gallery-qualification.json
node --expose-gc scripts/benchmark-composition-intelligence-engine.mjs --baseline-ref=0a673a9f77384b6fd6135e7c34acd24a47382f2e --repeats=3 --output=engine-benchmark.json
python3 scripts/package-intelligence-evaluator.py intelligence-owner.zip intelligence-extracted
```

The packager refuses uncommitted executable inputs, binds commit/tree/module digests, lists every package file with SHA-256, and independently extracts and rechecks the archive. The owner package contains the standalone HTML, artwork, source, focused tests, evidence and a minimal dependency-free Node harness. `npm test`, `npm run benchmark` and `npm run verify:gallery` work with an already installed Node 22/24; no npm dependency installation is required.

## Performance observations

The baseline campaign precedes the retained allocation changes. Four unchanged workloads were run in fresh bounded Node processes, three interleaved baseline/candidate repetitions each. All 24 full receipts matched. The raw report records exact source hashes, host, memory, active populations, refused births, rendering and PNG costs.

| Workload | Baseline simulation median | Candidate median | Native render median | Peak process RSS | Peak active / refused births |
| --- | ---: | ---: | ---: | ---: | ---: |
| 640 × 480, 320 ticks | 514.1 ms | 385.5 ms | 306.0 ms | 82.2 MiB | 1264 / 0 |
| 1024 × 768, 360 ticks | 1115.7 ms | 1140.1 ms | 481.3 ms | 112.0 MiB | 1977 / 0 |
| Four populations, capacity 4096 | 2320.7 ms | 1394.3 ms | 1164.2 ms | 115.9 MiB | 4096 / 2056 |
| 96 × 96, 4096 ticks | 551.1 ms | 332.1 ms | 265.8 ms | 74.3 MiB | 64 / 3903 |

These are shared Linux-host observations. The large-plate median is **2.19% slower**, and variance is substantial. The unchanged-work simulation throughputs are approximately 0.476, 0.265, 0.586 and 0.778 million agent steps/second respectively; these are not device guarantees. The sparse-paint fixture reduced its stated mask-storage estimate from 6912 to 1728 bytes while retaining all five golden identities. This estimate is not whole-process memory.

The measured optimization engine SHA is `9f288f1bfc052780aecdbe77568f6eaa43b6b52710f73736fe5848c376fbe47c`. The later immutable-iterator correction is explicitly identified as an unretimed follow-up in that report. Final CI runs the benchmark again on its exact candidate, with separate host metadata.

The eight archived 1920 × 1440 exports cost about 1.48–5.52 seconds each on their recorded render host, including rasterization, archival PNG encoding and independent decode. Their detailed costs are in the gallery; source and timing differences are explicit. No artistic complexity, population count or lifetime was reduced to manufacture a speed claim.

## Capacity and admission boundaries

The model admits at most 8192 active agents, 4096 ticks, 32 fields, 16 materials, 128 emitters, 2048 exact commands, 131072 environment cells and two million journal marks, with additional agent-tick, field and environment work budgets. Sparse storage applies to painted masks; the seven-channel environmental grid is bounded dense storage. Agent saturation records refused births. Journal exhaustion refuses the next entire tick and preserves the preceding valid state.

Output admits up to 8192 pixels per axis, 33,554,432 assembled pixels, 64× magnification and 65,536 tiles, plus explicit coverage and reference limits. Tile iteration avoids a whole-image allocation within its admitted geometry; the ordinary PNG export assembles a bounded complete image. Very large or densely overlapping output can refuse and should be reframed or resized explicitly.

Simulation and export use cooperative browser scheduling, not a worker or GPU speed guarantee. A single expensive tick, receipt hash or dense raster tile can still delay interaction. Full supported limits are admission bounds, not a claim that every admitted combination is comfortably interactive.

Physical Windows Firefox/TITAN RTX performance, display/driver behavior, large-print proofing and the owner's aesthetic selection remain unperformed admission steps. The independently executable evaluator and owner guide make them concrete. The v3 implementation is CPU-based; possession of a TITAN RTX does not establish acceleration. No merge or promotion into historical production authority is authorized.
