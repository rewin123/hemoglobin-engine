# Benchmarks

## Main engine

The [million-entity movement benchmark](movement.blood) times movement
separately from world creation. From the repository root, build one binary
for all three modes.

```sh
BLOOD_CPU=native blood build hb.measure.main --release --opt 3 -o hb
./hb          # world.run_system(hb.movement)
./hb --each   # The same World with direct iteration via world.each
./hb --group  # A fixed Group<Position, Velocity>
```

After eight warm-up ticks, the program prints the tick count for verification,
the allocation count, and 256 timings in nanoseconds. To compare medians, use
the same build and alternate the order of runs.

The following measurements predate `run_system`. Each mode ran four times on
an Apple M4 with Blood 0.0.28, for a total of 1,024 ticks per mode.

| Mode | p50, ms | p95, ms | p99, ms | Allocations during timed ticks |
|---|---:|---:|---:|---:|
| World | 0.508 | 0.566 | 0.616 | 0 |
| Group | 0.516 | 0.604 | 0.697 | 0 |

Both modes use the same loop over dense slices. The small difference does
not establish an advantage for either storage strategy. The timings exclude
registration, initial alignment, membership changes, and rendering.

## Storage comparison

[Storage](storage/README.md) is a standalone Blood package with four
prototypes, workloads with changing membership, a parallel test, and data
exchange with JavaScript through WASM. The [historical results](storage/results/)
apply to these prototypes.

## Movement in WebAssembly

Build the package in `web`, then run `node benchmarks/transform.mjs 1000`
from the repository root. Three worlds perform the same position update.
In the first, JS iterates over dynamic components. In the second, JS reads
native pools. In the third, `linearMotion` runs entirely in Blood. All three
use the same fields, velocities, and 0.25-second time step with rotation
disabled. After 30 warm-up ticks, the benchmark takes 150 measurements,
rotates the execution order, and verifies the final position. Loading,
entity creation, and rendering are outside the timed tick.

See the [showcase benchmarks](showcase/README.md) for browser flight
systems, Bevy query variants, and native build times and cache sizes.
