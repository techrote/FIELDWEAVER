# Composition 003 evidence ledger

Experimental / Draft / HOLD. These records distinguish source identity, artwork equality, host performance and owner admission.

## Baseline

`baseline-host.json` and `donor-benchmark.json` record the initial donor environment and actual capacity/scale trials. The donor is PR #99 at `a5a6a70354a4165478190845a7ca1e221bb86b1d`. Different capacities change the artwork; these trials are not equivalent-work speed comparisons. The initial unrestricted full suite did not complete on the shared host. Bounded isolated reruns and the independent CI campaigns replace that incomplete result; it is not reported as a pass.

## Engine comparison

`engine-benchmark.json` contains 24 fresh-process measurements: four identical recipes, three interleaved baseline/current repetitions, with all complete receipts equal. Baseline commit is `0a673a9f77384b6fd6135e7c34acd24a47382f2e`. The measured candidate engine SHA-256 is `9f288f1bfc052780aecdbe77568f6eaa43b6b52710f73736fe5848c376fbe47c`. The later fixed-endpoint journal guard is a correctness follow-up, explicitly recorded as unretimed in this local comparison. The final CI workflow measures its own exact candidate again.

The host is shared Linux/Node 24.22.3 on a reported Xeon Platinum 8370C, not Windows/TITAN RTX. Simulation, native rendering, receipt calculation and PNG packaging are separated. Whole-process peak RSS includes imports and a stated identical warmup. Raw population counts, refused births, journal lengths and agent steps remain in each row. The large-workload median regression and timing variance are retained. No artwork complexity was reduced to improve these measurements.

## Full archived-art replay

`gallery-qualification.json` records a fresh final-engine replay of all **55 rendered recipes**, including **85 native time frames** and **eight 1920 × 1440 outputs**. Every complete receipt matched. Every recipe was independently reopened, sought backward and advanced again. Full outputs used 257 × 193 tiles rather than the archive's 320 × 256 layout and matched exact RGBA identities. Peak child-process RSS in this campaign was 210,673,664 bytes; this larger figure includes repeated independent runners and full-resolution comparison allocations, so it is a different workload from the engine benchmark.

The source bound by that replay is engine SHA-256 `5bd0418a2af6c479583c6357782fa3de30b357ef4b67a80a4dd05e0bae254120` and renderer SHA-256 `9861d1d99bed5de48d70d96e7c9b0b635fbc669bc693270a2ce71f34d8c96926`. The original render records retain engine SHA-256 `f48871c2449d61edd8662db25fa3c9e8396c4bcde577fa2193a589635dd65842`. Their differing source hashes are intentional and are connected by measured full-receipt equality, not a renamed version string.

The frozen rendering directory also contained one temporary inspection composite. Consequently, this raw replay report counts 100 PNGs. That composite is excluded from delivery. `gallery-archive-qualification.json` independently validates the **99 delivered PNGs**, all CRCs/decoded hashes, all 55 work records and their correspondence to the freshly replayed directory. Its `currentEngineReplay` field correctly says that it is an artifact-comparison run; the fresh simulation evidence is the companion report above. The delivered set contains 85 native frames, eight full exports and six editorial contact/comparison sheets.

The parent graph resolves all 33 recorded parent edges to editable recipes. This includes four preceding authored studies, eighteen mutation siblings, the recipe-development bridge chain and the three-parent confluence. Images and receipts were not rewritten after the optimized engine qualified against them.

## Numerical and browser campaign

The focused final source has 48 tests: 19 engine, ten independent raster/export, twelve evolution and seven authoring/standalone. Parent local runs passed 29 engine/raster tests and 19 authoring/evolution tests. Real CI repeats those tests on Node 22 and 24, rebuilds the offline evaluator byte-for-byte and checks all donor-preservation paths.

At checkpoint `e30de5d391655b0906a9a294d9aa8f27aedddda3`, the dedicated workflow [48122880425](https://github.com/techrote/FIELDWEAVER/actions/runs/48122880425) passed five jobs, including Chrome and Firefox offline and served operation, full gallery generation and independently extracted owner delivery. Historical workflow [48122880162](https://github.com/techrote/FIELDWEAVER/actions/runs/48122880162) passed all four jobs; its Node suite contained 217 passing tests. Those are exact checkpoint results. The later asynchronous fixes, final gallery and final source receive their own run; the Draft PR records that final commit and run identity.

Browser downloads are checked against independently run Node recipes and exact PNG bytes/decoded pixels. Screenshots are actual browser captures. The final browser script also executes the complete Ocean composition, cancels and resumes exact replay, seeks backward and checks its final receipt against Node. Native Firefox may enforce a 500-pixel minimum inner viewport even when 420 is requested; evidence records the observed width.

## Reproducible owner admission

The owner ZIP binds its Git commit/tree, module SHA-256 values, evaluator digest and every included file. Its packager refuses dirty executable inputs and verifies extracted bytes. It contains dependency-free source, tests and benchmark commands as well as the HTML and actual artwork. The browser-only evaluator needs no installation or service; optional software tests require an existing Node 22/24 installation.

Windows Firefox/TITAN RTX hardware behavior, extended interactive workloads on that machine, large physical proofs, edge-crop decisions and independent aesthetic admission remain open. No Linux benchmark, descriptor or successful receipt comparison substitutes for those decisions. The PR must remain Draft / HOLD and must not merge itself.
