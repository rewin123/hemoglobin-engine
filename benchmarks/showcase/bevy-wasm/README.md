# Bevy ECS in the browser flight benchmark

The [fly system](src/lib.rs) updates all three coordinates of every bird
in a single call to `World::run_system_with(id, dt)`. This variant of
`run_system` accepts an `f32` input. The world, entities, and registered
system persist between calls. Rotation, scale, and velocity stay unchanged.

## Build and verify

Tested with Rust 1.101.0 and `bevy_ecs` 0.20.1 with default features,
targeting `wasm32-unknown-unknown`. The release profile in
[Cargo.toml](Cargo.toml) sets `opt-level = 3`, `lto = "fat"`,
`codegen-units = 1`, `panic = "abort"`, and `strip = "symbols"`.
No extra `RUSTFLAGS` are required.

Run these commands from `benchmarks/showcase/bevy-wasm`.

```sh
rustup target add wasm32-unknown-unknown
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$PWD/target}"
cargo build --release --locked --target wasm32-unknown-unknown
wasm="$CARGO_TARGET_DIR/wasm32-unknown-unknown/release/bevy_flight.wasm"
node verify.mjs "$wasm"
```

For the [browser benchmark](../../../web/examples/showcase/bench.js),
place the output alongside the demo at `web/examples/showcase/vendor/bevy.wasm`.
The module has no imports and runs without wasm-bindgen glue code.

## ABI

1. Instantiate the module with `new WebAssembly.Instance(module, {})`.
   Call `ptr = exports.init(count) >>> 0`.
2. Create `new Float32Array(exports.memory.buffer, ptr, 13 * count)`.
   Write all `Transform` rows first, each containing ten values
   `x y z qx qy qz qw sx sy sz`. Then write all `LinearVelocity` rows,
   each containing three values `x y z`, in the same entity order.
3. Call `exports.setup()` to create the world. For warm-up and each timed
   step, call only `exports.step(Math.fround(1 / 60))`.
4. Outside the timed region, call `exports.readback()` and create a fresh
   `Float32Array` at the same address. Memory may grow during world creation.
   The first three values in each `Transform` row hold the current world
   coordinates in the original entity order.

Calling `init` again resets the world and may return a different address.
`verify.mjs` checks that the module has no imports and verifies the results
for 0, 1, 100,000, and 3 rows with several time steps.
