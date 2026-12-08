# Composition intelligence engine v3 — implementation contract

Experimental / Draft / HOLD. This model is a new finite-plate Q8 simulation; v1/v2 and historical FIELDWEAVER semantics are not reinterpreted.

## Recipe API

Module `src/experimental/composition-intelligence/engine.js` exports `VERSION` (`fw-composition-intelligence-v3`), `limits`, `TYPES`, `MODES`, `SHAPES`, `COMMANDS`, `normalize`, `parse`, `recipeHash`, `create`, `compileRamp`, `hash`, and `defaultRecipe`.

The top-level fields are `version,title,seed,width,height,ticks,capacity,segmentCapacity,background,palette,materials,fields,emitters,environment,commands,lineage`. Dimensions are world pixels, positions/velocities are integrated in Q8. Width/height up to 2048 with at most 2,097,152 world pixels; duration up to 4096; 8192 active agents; capacity*ticks <= 12,000,000; ordered segment capacity up to 2,000,000. CPU raster export is independent of simulation resolution.

Most new optional attributes below receive explicit defaults in normalization. Existing donor-shaped fields/materials/emitters can be used after explicitly changing to v3 and adding environment. This is re-authoring, **not** a byte-equivalent migration. Direct v1/v2 import refuses.

- `environment`: `{cellSize:8,decay:1,diffusion:24,regeneration:1,nutrient:160,erosion:0,windX:0,windY:0}`. Cell size is 4/8/16/32, with at most 131072 cells. Other values 0..256 (nutrient 0..4095; wind -256..256). Persistent trail, nutrient, sediment and four population channels, bounded integer double-buffer updates; external plate neighbours are closed/no flux.
- Field donor attributes: `{type,x,y,strength,radius,period,dx,dy,mask:[left,top,right,bottom],maskShape:'rect'|'ellipse',start,end}`. Types: `flow,vortex,radial,fault,quantize,wave,trail,curl,ridge,resource,population`. New attrs `{parent:-1,blend:'add',weight:256,scale:1,population:-1,channel:0,paint:[]}`. Parent is -1 or earlier field index; child inherits ancestral support and weight. Blend `add|mix|rotate`; scale 1..16; population -1 or 0..3; channel 0..3. `paint` is an ordered array of `{x,y,radius,value}`: value -256..256, radius 1..512 world pixels. If any positive stroke exists, paint starts empty; otherwise full. Circular soft brush weights are sampled at environmental cell centres, saturating 0..256. Paint combines with analytic masks. Maximum 512 strokes per field / 4096 total.
- Material donor attrs: `{mode,memory,speed,life,alpha,branch,color,width,lut:[four bytes]}`. Modes `ink,filament,dust,shard,erase,root,hypha,sediment,fracture`. New attrs `{population:0,trail:0,nutrient:0,crowd:0,foreign:0,deposit:12,consume:0,reinforce:12,erosion:0,metabolism:0,reconnect:0,maxGeneration:4,branchSpread:112,nextMaterial:-1}`. Signed responses -256..256; deposit/consume/reinforce/erosion/metabolism 0..64; reconnect 0..32 world pixels; maxGeneration 0..8; branchSpread 16..256; nextMaterial -1 or material index. Resource/age affect root/hypha branching and alpha. Next material transition at lifetime preserves identity but resets age (max eight transitions). Branching is bounded by generation/capacity/birth budgets. Reconnection closes a tip against a recent different-root trail in a bounded spatial neighbourhood and retires that tip.
- Emitter donor attrs unchanged, with optional `{population:-1}` override (-1 uses material population). Shape `point,line,box,ring`; ring uses a deterministic integer 16-direction table; dx/dy are ellipse radii. Rate up to 64. At most 128 emitters.
- Commands donor shape `{id,tick,type,target,value}`, stable `(tick,id)` order. Types `field-strength,field-x,field-y,field-weight,emitter-x,emitter-y,emitter-rate,palette-shift,freeze,palette-r,palette-g,palette-b,material-trail,material-nutrient,material-crowd,material-foreign,material-branch,environment-decay,environment-diffusion,environment-regeneration,environment-windX,environment-windY`. Up to 2048 commands. `compileRamp(recipe,{type,target,start,end,stride,value})` compiles exact integer commands and refuses overlaps.
- `lineage`: null or `{parents:[recipeHash,...],seed,method,operations:[string,...]}`. 1..8 parent hashes, method max 80 chars, operations 1..128 strings each <=400 chars. Own top-level metadata must remain outside recipe unless approved.

## Runner

`create(recipe)` exposes `recipe`, integer `tick`, `step()`, `runTo(tick)`, `seek(tick)` (backward seek replays from initial state), `receipt()`, `stateReceipt()`, `pixels()`, `segments()` (defensive array; avoid at scale), `iterateSegments()` (ordered iterator), `environment()` (defensive channel arrays/dimensions), `diagnostics()` (cheap counters, memory and population counts). `defaultRecipe(overrides={})` creates a validated small example. `receipt()` renders at native world-pixel resolution and includes version/recipeHash/tick/stateHash/environmentHash/segmentHash/rgbaHash/counters/descriptors. No timing values enter receipt or state hashes.

Segments use `{x0,y0,x1,y1,width,color:[r,g,b],alpha,mode:'over'|'erase'}`. All geometry including width is Q8 WORLD coordinates. Raster consumes one globally simulated ordered journal; output tiling never simulates independent tiles. The renderer module is parent-owned `render.js`; `renderJournal({width,height,background},iterable,options)` supplies pixels/hash/stats.

Agent admission saturates by refusing births with counters. Journal exhaustion refuses the next whole tick before state mutation; the previous tick remains valid. Refusal is recoverable by reopening the recipe with a larger explicit journal budget (which changes recipe identity). Environmental arrays and agent arrays are bounded, and sparse painted masks allocate 8×8 typed blocks only inside authored stroke bounds. Typed journal chunks are allocated on demand.

## Corrective mechanism qualification

The first executable v3 checkpoint was independently reviewed before gallery receipt freezing. Two defects were corrected: a tip now searches and captures a previous different-root anchor **before** writing its current anchor, so contacts inside one environmental cell can close; and consumption/metabolism is charged exactly once per successful motion tick, independent of dust mark cadence or the extra segment used to draw a reconnection. Environmental deposition still follows the ordered physical marks. Material transitions reset age before branching, so a transition cannot accidentally branch with its previous material's coefficients. Dedicated two-tip, nutrient ledger, dust starvation and transition witnesses exercise these semantics. The early v3 development receipt was intentionally superseded; donor v1/v2 and canonical receipts remain unchanged.

### Source identity without native raster

`stateReceipt()` records version, recipe, tick, full logical state, environment and ordered segment identities and canonical counters. It deliberately omits the raw image hash and visual descriptors and does not allocate or invoke a raster. This allows a cropped or reduced export to authenticate its globally simulated source independently of native-image coverage limits. The export's own output frame and RGBA hash remain explicit. `receipt()` retains the full native-image contract unchanged. Both omit transient allocation estimates and refusal text.

## Allocation and exact-work performance

The retained implementation reuses typed scratch vectors, indexes those vectors directly, skips environmental diffusion only while a channel is provably uniform, and stores painted masks in sparse 8×8 Uint16 blocks. The channel activity flag is memoization: any consumption/deposition reactivates its channel and subsequent uniform detection can retire it. None of these caches appears in model identities. The painted-mask golden was frozen from the prior per-cell Map implementation; its 216 non-default cells preserve recipe/state/environment/journal/RGBA identities while estimated mask storage falls from 6912 to 1728 bytes. Typed-storage counts and Map overhead estimates are reported separately from process RSS.

`docs/evidence/composition-003/engine-benchmark.json` contains every timing, complete receipt, source SHA-256, memory sample and maximum process RSS for 24 fresh, serial Node processes (four unchanged workloads × baseline/candidate × three interleaved repeats). The baseline is published commit `0a673a9f77384b6fd6135e7c34acd24a47382f2e`. Every complete receipt matched, including active populations, refused births and raw pixels; no workload was simplified.

| Workload | Baseline median simulation | Candidate median simulation | Change | Candidate peak process RSS |
| --- | ---: | ---: | ---: | ---: |
| 640×480 ecological plate, 320 ticks | 514.1 ms | 385.5 ms | −25.0% | 82.18 MiB |
| 1024×768 ecological plate, 360 ticks | 1115.7 ms | 1140.1 ms | **+2.19%** | 111.98 MiB |
| Four populations, capacity 4096, 360 ticks | 2320.7 ms | 1394.3 ms | −39.9% | 115.90 MiB |
| 96×96 environmental history, 4096 ticks | 551.1 ms | 332.1 ms | −39.7% | 74.30 MiB |

Host timing variance is substantial: the large baseline's individual simulations ranged 774–2029 ms while the candidate ranged 979–1299 ms. The large-workload median regression is retained explicitly; these measurements do not establish a universal speedup or a physical Windows/TITAN result. Rendering code is unchanged, and its separately recorded time also varies strongly between runs. The first scratch-vector formulation used typed-array destructuring and showed standard/dense median regressions of approximately 13%/28%; it was revised to indexed reads before the retained campaign. A stable machine-specific admission benchmark remains required.

Reproduce with a full-history checkout:

```sh
node --expose-gc --max-old-space-size=256 scripts/benchmark-composition-intelligence-engine.mjs --repeats=3 --baseline-ref=0a673a9f77384b6fd6135e7c34acd24a47382f2e --output=engine-benchmark.json
```

Peak RSS belongs to each fresh child and includes module loading and an identical small warmup. Simulation, native raster, receipt after raster, and PNG encoding costs are measured separately. This is CPU execution; there is no GPU acceleration or canonical compatibility claim with another FIELDWEAVER engine.

### Stable journal views during asynchronous export

`iterateSegments(startIndex)` snapshots the journal endpoint when requested. Existing journal records are immutable; later appended records cannot enter that iterator. This matters when export yields to the UI: a step followed by a backwards seek to the original tick must not make an old iterator include a later tick's strokes while the visible runner has returned to its original tick. Dedicated append/seek and asynchronous export witnesses verify the source state and exact pixels remain bound. Snapshotting only an integer endpoint preserves bounded memory and does not copy the journal.

The performance campaign above measured engine source SHA-256 `9f288f1bfc052780aecdbe77568f6eaa43b6b52710f73736fe5848c376fbe47c`. The subsequent journal-extent correctness guard changes source SHA-256 to `5bd0418a2af6c479583c6357782fa3de30b357ef4b67a80a4dd05e0bae254120` without changing the standard or sparse-painted golden model/image identities. Its iterator and asynchronous export regressions passed; it was not retimed. The JSON evidence explicitly records this follow-up rather than relabelling earlier timing as an exact-head result.
