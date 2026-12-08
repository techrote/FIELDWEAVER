# Composition intelligence 003 — owner evaluator

**Experimental / Draft / HOLD.** This instrument has its own v3 simulation and raster semantics. It does not replace the original FIELDWEAVER application, Infinite Plate, accepted exhibition, or composition 002 interpreter. Numerical qualification does not grant artistic admission.

## Open the instrument

Extract the supplied owner archive and open **`intelligence-evaluator.html`** directly in Firefox. No installer, local server, account or network connection is required. The file contains the engine, renderer, authoring interface and all authored recipe definitions. The companion static artwork review page is in `gallery/experimental/composition-003/review.html` when included in the archive.

The source checkout also supports `node scripts/serve.mjs` and `http://127.0.0.1:4173/intelligence.html`. Rebuild the offline evaluator with `node scripts/build-intelligence-evaluator.mjs`. Its script and stylesheet have exact CSP hashes; editing the HTML by hand invalidates those hashes.

Choose a work in **Authored composition**, then **Load work** and **Play**. The plate shows the exact experimental CPU raster at world-pixel resolution, scaled by CSS for display. Guides and diagnostic views are separate overlays and never enter artwork exports. Candidate cards use smaller display thumbnails; their receipts refer to complete native-resolution model output.

For source qualification, record the source commit from the archive manifest, the browser version, and the selected recipe identity. An evaluator rebuilt from another commit is a different delivery candidate even if its interface looks the same.

## Paint an environment

The left inspector has four ordinary tabs: **Fields**, **Materials**, **Emitters**, and **Memory**. Arrow keys move between these tabs. Fields expose operator, parent support, composition order and blending, weight, spatial scale, population/channel filtering, rectangular or elliptical support, activation ticks, and all operator parameters. Materials expose steering, age response, branching generations, reconnection, population interactions, deposition, erosion, consumption and lifecycle transitions. Emitters expose source geometry, launch, rate, population and timing. Memory exposes the environmental grid, diffusion, decay, regeneration, resource level and wind, plus palette, active agent capacity and journal capacity.

Select **Paint field mask** or **Erase field mask** above the canvas. Set an integer brush radius and weight, then drag. A gesture becomes explicit ordered signed circle dabs in the recipe. A first positive dab creates painted support on an empty base; a mask containing only negative dabs carves the full analytic support. The environmental cell size determines how this support is sampled. **Clear brush edits** restores the analytic support; **Remove last brush dab** removes one saved dab. **Undo** reverses the entire gesture.

The authoring canvas is keyboard accessible. Tab to it, use arrows to move the cursor, hold Shift for ten-pixel movement, and press Enter to place or paint. Escape cancels an unfinished pointer gesture. **Place field** and **Place emitter** use the same cursor; **Drag field support** authors an analytic rectangle. A one-point keyboard rectangle deliberately covers one world pixel; use numeric mask bounds for a larger keyboard-authored region.

**Earlier** and **Later** change field evaluation order while remapping parent and timeline references. A child cannot move before its parent; reparent it explicitly before crossing that boundary. Removing a field reparents its children to the removed field's parent. Removing a material refuses while an emitter or another material's lifecycle still references it. These operations do not silently retarget dependent references.

## Direct development over time

**One tick** advances exactly one simulation tick. **Seek** replays to the entered integer tick. Backward seeks restore initial state and replay forward. By default, a recipe edit replays to the current tick; choose **Reset to tick zero** to inspect a fresh start instead. Simulation batches yield between bounded work units; timing measurements influence presentation scheduling, not canonical equations or random streams.

Timeline events apply before the named tick advances. **Record at current tick** records an explicit event at the current boundary, pauses and replays to that boundary. Advance one more tick to observe its first effect. **Compile linear transition** expands a numeric transition into ordinary integer-tick commands. A stride of one authors every tick; larger strides are explicitly stepped. Overlapping automation and command-budget overflow refuse.

The inspectors and authoring guides show base recipe inputs. Earlier timeline commands can override those inputs at the displayed tick; record a new event at the current boundary to intervene after an earlier override.

**Save recipe** saves only canonical recipe inputs and lineage. **Save workspace** also saves the exact current tick, artist constraints and up to four pinned parents. Reopen either through **Open recipe / workspace**. A recipe opens at tick zero; a workspace replays to its saved tick. Import validation completes before replacing current work. An import whose file read finishes after a newer edit is cancelled, so a delayed read cannot silently overwrite that newer edit.

Keep the same source version, recipe, seed, capacities and tick when comparing identities. Capacity is part of the recipe and can change which births are accepted. Increasing journal capacity creates a new recipe identity even if the earlier portion of its trajectory happens to match.

## Develop and compare a family

The evolution region confines mutation targets; it is distinct from an individual field's support mask. Author it numerically or choose **Drag evolution region**. Set explicit mutation ranges, lock fields/materials/emitters, and specify acceptable negative space or edge occupancy. Named density regions let you constrain local occupancy in addition to whole-image balance.

**Render candidates** runs isolated complete simulations at the explicit comparison tick. Each candidate retains its actual recipe, lineage and image identity. The six mechanisms include structural, flow, ecological, rhythmic, chromatic and region-conditioned development; a constrained mechanism may refuse instead of inventing a no-op child. A failed candidate remains visibly reported.

**Highlight diverse survivors** identifies a subset that covers different spatial descriptors while respecting artist constraints. It is not a beauty score and does not delete the other candidates. If density-zone geometry changes, render candidates again so their diagnostics include those regions. Judge the actual images, then **Develop this candidate** to continue from one.

**Pin current parent** retains an exact recipe. **Compare pinned A / current B** replays both at the same tick, with each plate's own framing. **Recombine pinned parents** includes the current recipe and distinct pinned parents, recording every parent identity and the resulting structural decisions. Up to four pinned parents survive workspace reopening. Clear the parent set when starting a different comparison family.

## Export and assess the candidate

Set the crop in world coordinates, the output dimensions in pixels, and raster tile dimensions. Output and crop aspect ratios must match exactly. Width/height changes synchronize the other dimension when the exact integer ratio permits it; an incompatible ratio refuses. **Native size** restores one output pixel per world pixel. **Four times native** requests four-times magnification within the output and work budgets.

An export uses **one globally coupled simulation**. Tiles partition its ordered deposition raster; they do not simulate independent regions. The PNG comes from the CPU raster, with a provenance sidecar containing the source identity, target tick, crop and output pixel identity. The live display is not an export source. Browsers may ask whether to allow the PNG and sidecar as multiple downloads.

Use **Cancel work** to stop pending replay, exploration or export. No incomplete PNG is downloaded. Agent saturation refuses births and reports the count. Journal exhaustion refuses the next whole tick, preserving the previous valid state. A preview/export raster work-budget refusal is explicit; the simulation recipe and completed state remain recoverable. Save a workspace before revising capacities or framing.

For the owner's Windows 11 / Firefox / TITAN RTX evaluation, inspect the following in the actual browser:

- Load several works from different structural families. Inspect native-detail output, negative space, clipping, tonal separation, repeated motifs and whether environmental interactions produce useful structure. Mark individual works **admit**, **revise**, or **reject** independently of numerical results.
- Seek forward, backward, then forward to the same tick. Save a workspace, close the tab, reopen the offline HTML and load the workspace. Compare the exact recipe, state and image identities at that tick.
- Paint and erase a mask, move an emitter, edit a material response, reorder a valid field layer, record an intervention and compile a transition. Check undo/redo and whether the app remains usable during replay.
- Render a mutation family, apply constraints, compare pinned parents and develop a child. Inspect whether the retained alternatives are meaningfully different rather than simply noisier.
- Export a chosen work at a practical large size and with two different tile shapes. Compare decoded image pixels or the reported image hashes. Record export time, interaction delays, peak browser process memory and any capacity refusal.

The UI's timings describe this browser run and are not a hardware-independent speed claim. The simulation and reference raster are CPU-based; a TITAN RTX does not by itself establish acceleration. Physical owner-browser acceptance, sustained workload suitability and independent artistic admission remain separate obligations until actually performed and recorded.
