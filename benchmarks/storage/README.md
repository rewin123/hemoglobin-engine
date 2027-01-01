# ECS storage comparison

This standalone package uses Blood 0.0.28. All four prototypes represent
positions and velocities with two `i64` values each. Empty tags represent
status flags.

- [Archetype](src/archetype.blood) stores tables by exact mask, caches two
  query plans, and looks up transitions by mask in a `Map`.
- [Sparse](src/pools.blood) uses separate dense arrays with reverse indices.
- **Grouped** aligns positions and velocities at the start of their arrays
  and stores statuses separately in sparse sets.
- **Bitset** uses the same movement group and separate bit masks for statuses.

All variants implement the [same operations](src/world.blood). The experiment
assigns dense, sequential IDs. The main engine adds generation checks and
automatic grouping of component pairs. It has a [separate benchmark](../movement.blood).

## Running from benchmarks/storage

```sh
blood check
blood lint
blood test --engine native
node run.mjs
# Include WebAssembly when the system Clang lacks wasm32 support
WASM_CC=/path/to/wasi-sdk/bin/clang BLOOD_WASM_LD=/path/to/wasi-sdk/bin/wasm-ld node run.mjs --web
```

Both commands overwrite [summary.csv](results/summary.csv) and
[samples.json](results/samples.json). The first saves only native results.
Node.js runs the processes sequentially, checks the checksums, and collects
statistics. All storage implementations and systems use Blood.

## Results on Apple M4

The table shows median tick times in microseconds. The lifecycle row covers
the full cycle. The wasm row includes writing coordinates to linear memory.

| Scenario | Entities | Archetype | Sparse | Grouped | Bitset |
|---|---:|---:|---:|---:|---:|
| dense | 1000000 | 662.92 | 1028.50 | 651.33 | 646.17 |
| rare | 100000 | 3.21 | 7.46 | 3.21 | 3.17 |
| filter | 100000 | 8.13 | 127.42 | 95.54 | 28.67 |
| tags | 100000 | 186.63 | 94.63 | 95.33 | 18.92 |
| churn_100 | 100000 | 12.33 | 110.04 | 128.21 | 28.71 |
| churn_500 | 100000 | 18.83 | 138.38 | 132.96 | 30.83 |
| churn_1000 | 100000 | 26.50 | 178.79 | 170.88 | 31.33 |
| churn_1500 | 100000 | 36.00 | 210.54 | 203.75 | 33.58 |
| churn_2000 | 100000 | 43.29 | 228.83 | 228.54 | 34.71 |
| churn_5000 | 100000 | 100.25 | 344.75 | 311.50 | 40.96 |
| churn | 100000 | 190.75 | 426.21 | 406.92 | 49.71 |
| repack | 100000 | 219.71 | 162.75 | 143.33 | 145.67 |
| fragment | 100000 | 242.42 | 105.58 | 65.13 | 66.04 |
| fragment_query | 100000 | 34.08 | 116.25 | 98.04 | 29.79 |
| lifecycle | 100000 | 1951.17 | 2172.42 | 2250.29 | 2245.88 |
| serial | 1000000 | 478.00 | 655.25 | 457.71 | 459.54 |
| parallel | 1000000 | 239.46 | 358.63 | 235.17 | 232.71 |
| wasm | 100000 | 232.38 | 279.63 | 170.88 | 170.17 |

Three variants share the same loop for dense movement. Treat differences
of a few percent here as noise. With 20 independent tags, the test generated
95,377 tables for 100,000 entities. This deliberately stresses fragmentation.
A typical game may have a very different distribution. For the six-tag filter,
Bitset overtook Archetype between 1,000 and 1,500 toggles per tick. The
crossover depends on the workload and implementation.

## Methodology

The test ran on an Apple M4 with 24 GiB of memory, macOS arm64, Apple Clang 16,
WASI SDK 32 (Clang 22.1.0), and Node.js 22.23.1. The native build used
`BLOOD_CPU=native`. Both builds used `--release --opt 3`.

The order rotated across four rounds. Each scenario and variant ran for eight
warm-up ticks and 64 timed ticks per round. Percentiles p50, p95, and p99
use the ceiling of the rank across 256 samples. The seed in
[workloads.blood](src/workloads.blood) reproduces the input sequences.

- **dense** moves every entity. **rare** moves every twentieth entity.
- **filter** uses six random tags. Moving requires tag 0 and excludes tags 1 and 2.
- **tags** toggles 10,000 random tags without movement. **churn** does the
  same and then filters. A suffix specifies a different toggle count.
  The same target can be selected more than once.
- **repack** toggles velocity membership 10,000 times and then updates
  positions. Half the entities start with a velocity.
- **fragment** and **fragment_query** use 20 random tags. The former runs
  without a filter and the latter uses the same filter as **filter**.
- **lifecycle** creates a world, adds all entities with velocities, reads
  positions, removes the entities in shuffled order, and frees the world.
- **serial** and **parallel** process eight independent worlds of 125,000
  entities each. Four run movement and four run gravity. The parallel test
  sets `BLOOD_THREADS=4`. This measures work partitioning without a
  dependency scheduler for a shared world.
- **wasm** moves entities and writes 800,000 bytes of XY data in ID order.
  JS gets an `Int32Array` view of WASM memory. Copying to a separate array
  is timed independently. Node.js verifies every coordinate in the last
  frame without a browser or rendering.

Each run in `samples.json` has a `samples` array of triples containing
nanoseconds, allocations, and bytes. CSV durations are in nanoseconds.
Peak process RSS on macOS includes bookkeeping and precomputed operations.
The `setup_*` fields cover world creation, which is already part of the
tick for lifecycle. The `mean_*` fields give the average allocation count
and bytes requested per tick using current-thread counters. These fields
are omitted for parallel and wasm.

A [separate replay](src/traffic.blood) counts the logical bytes of positions
and velocities moved as membership changes. It excludes indices, buffer
growth, and new components. This estimates the amount of rearrangement.
Measuring actual memory traffic would require hardware counters.
