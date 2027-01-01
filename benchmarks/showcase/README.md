# Position updates and build costs

The video draws on two experiments on a cloud Linux x86-64 machine with a
4-vCPU quota. The browser test measures the time to run a game logic step.
The native test measures development build time and on-disk build cache size.

## 100,000 birds in Chromium 156

| Implementation | Position update | Median ms per step |
|---|---|---:|
| Blood → WASM | Generated loop over a fixed `BloodGroup` | 0.186 |
| Bevy ECS 0.20.1 → WASM | Registered system with a `Query` | 0.341 |
| bitECS 0.4.0 → JS | Query entity IDs and index arrays by ID | 0.527 |
| JavaScript | Direct loop over `Float32Array` | 0.641 |

[Benchmark code](../../web/examples/showcase/bench.js) · [All samples](flight.json) · [Bevy WASM source](bevy-wasm/)

All four implementations use the same deterministic input, with ten `f32`
fields in `Transform` and three in `LinearVelocity`. Each updates only
`x`, `y`, and `z`. The test uses the original flight system, before the speed
multiplier edit in the demo. JavaScript rounds each product with `Math.fround`
and each sum by writing it to a `Float32Array`. WASM uses `f32` arithmetic.

The benchmark checks all 300,000 coordinates in the initial entity order
before and after timing. It then uses the same Canvas 2D renderer to draw
one frame per result with identical time, camera, and velocities. The test
compares all four channels of each of the 921,600 pixels, excluding counters
and titles. Any mismatch fails the test. One matching frame establishes
visual consistency for that frame. FPS is outside the scope of this test.

The Bevy module uses a [release build with optimization level 3 and fat LTO](bevy-wasm/README.md).
The Blood compiler and runtime were built with `--release`. The Blood browser
compiler emits the flight system directly as WASM. This generator has no
dev/release switch. Chromium runs JS and bitECS with its JIT compiler.

After 128 warm-up steps, each implementation runs 20 batches of 64 steps.
The order rotates between batches. Each of five fresh browser processes
reports the median of the per-batch mean step times. The table reports the
median of those five values. World creation, compilation, module loading,
rendering, and verification are outside the timer.

This workload has fixed membership. `BloodGroup` receives prearranged columns.
Bevy runs a registered world system and tracks component changes. bitECS
returns entity IDs from a query. JS works directly on dense arrays without
a query. These results do not cover the dynamic `World` with the `bloodSystem`
adapter, entity creation, neighbor searches, asset loading, or FPS.
The timed system updates individual coordinates. To try SIMD, select
**Edit Blood → SIMD example → Compile & run**.

For one run, open the [demo](https://hemoglobin-engine.aloftlens128.chatgpt.site/)
and click **Benchmark**. For five independent runs, install Playwright and
Chromium, build the web package, and run the following command from the
repository root. Omit `CHROMIUM` to use Playwright's browser.

```sh
CHROMIUM=/usr/bin/chromium node benchmarks/showcase/browser.cjs > flight-local.json
```

## What changes the Bevy result?

A separate run compares eight ways to update the same 100,000 birds.
The [runner](query-cost/run.cjs) uses the original Blood system and Bevy
module alongside a [patched build](query-cost/variants.patch) with additional
iteration strategies. Each strategy gets its own world. The runner checks
all 300,000 coordinates against Blood after warm-up and after timing. It
rotates the order over 24 batches of 64 steps per implementation, with 128
warm-up steps and five fresh Chromium processes. The table uses the same
median calculation as the video. Both the [first run](query-cost/results.json) and the [independent repeat](query-cost/repeat.json)
exclude rendering. Each column summarizes five processes.

| Strategy | Result key | First run, ms/step | Repeat, ms/step |
|---|---|---:|---:|
| Blood, fixed columns in WASM | `blood` | 0.170 | 0.199 |
| Bevy, original registered system | `original` | 0.324 | 0.347 |
| Bevy, same system in the patched build | `step` | 0.317 | 0.393 |
| Bevy, cached `QueryState` directly on the world | `cached` | 0.341 | 0.348 |
| Bevy, ordinary loop with change detection bypassed | `untracked` | 0.235 | 0.255 |
| Bevy, `contiguous_iter_mut()` | `dense` | 0.209 | 0.227 |
| Bevy, contiguous slices with change detection bypassed | `dense_untracked` | 0.167 | 0.180 |
| Bevy, `iter_mut().for_each(...)` | `each` | 0.211 | 0.220 |

[BloodGroup](../../web/src/blood.ts) allocates columns once and reuses them
while membership stays fixed. Bevy already reuses query state in a registered
system. Using a cached query directly did not improve this run. The choice
of iteration strategy and the cost of recording component changes both
matter here. With contiguous slices and change detection bypassed, Bevy
and Blood were within 2% of each other in the first run. In the repeat,
Bevy took about 10% less time per step than Blood in that configuration.
Bypassing change detection changes semantics. Systems that rely on `Changed<Transform>` can miss those writes.
The timings do not establish a general speed advantage for either ECS.

To reproduce this comparison, use the same browser prerequisites, Rust
toolchain, and WASM target as for the [Bevy module](bevy-wasm/README.md).
Run the following from the repository root with `patch` installed. The
temporary copy keeps the demo binary intact.

```sh
tmp=$(mktemp -d)
cp -R benchmarks/showcase/bevy-wasm "$tmp/probe"
patch -d "$tmp/probe" -p1 < benchmarks/showcase/query-cost/variants.patch
CARGO_TARGET_DIR="$tmp/target" cargo build --manifest-path "$tmp/probe/Cargo.toml" \
    --release --locked --target wasm32-unknown-unknown
wasm="$tmp/target/wasm32-unknown-unknown/release/bevy_flight.wasm"
node benchmarks/showcase/bevy-wasm/verify.mjs "$wasm"
CHROMIUM=/usr/bin/chromium node benchmarks/showcase/query-cost/run.cjs "$wasm" > "$tmp/measurements.json"
```

## Native development builds

| Metric | Hemoglobin / Blood 0.0.28 | bevy_ecs 0.20.1 / Rust 1.101.0 |
|---|---:|---:|
| Clean build | 4.91 s | 51.97 s |
| Cache after a clean build | 16.43 MiB | 316.32 MiB |
| Rebuild after changing speed | 0.74 s | 0.98 s |

[All runs](build.json) · [Script](build.py) · [Blood](flight.blood) · [Rust](bevy/src/main.rs)

Both programs use a `World` to create 100,000 pairs of `Transform` and
`LinearVelocity` components with `f32` fields. Each registers one movement
system and runs four ticks. Positions start at zero and velocity starts at
(64, 128, −64). A step of 1/64 allows exact verification of the sums. After
each build, the script runs the program and compares the bit patterns of the
three coordinate sums across all entities against the expected values.
Only the build is timed. The browser test uses different inputs and a 1/60 step.

Install Blood 0.0.28 and Rust 1.101.0. On Linux, run
`python3 benchmarks/showcase/build.py > flight-build-local.json` from the
repository root. The script fetches Cargo dependencies in advance. For each
toolchain, it starts three runs in separate directories with empty artifact
caches, then edits one constant five times per run. Clean build time and
cache size are the medians of three runs. Rebuild time is the median of
15 edits. The OS file cache stays warm between runs.

The script measures allocated disk blocks with `du -s -B1`. It counts the
isolated `XDG_CACHE_HOME/blood` for Blood and Cargo's `target` directory
minus the executable for Rust. `du` counts hard links to the executable once.
Compilers, downloaded package sources, and final binaries are excluded.
Both builds omit graphics dependencies, rendering, and full game code.
The Rust program uses `bevy_ecs` with default features, without the rest
of the Bevy engine.

The default dev profiles differ. An additional clean Rust build with
`CARGO_PROFILE_DEV_DEBUG=0` used **181.38 MiB** of cache. Debug settings
can materially change the result. These numbers apply to the programs and
profiles above. Other games, release builds, and total toolchain installation
sizes require separate measurements.

Earlier runs [before SIMD](build-before-simd.json) and
[for the second video](build-v2.json) used a different workload with one
million entities.
