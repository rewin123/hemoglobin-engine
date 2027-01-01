# Compiling Blood systems in the browser

`compiler.wasm` combines the [Blood 0.0.28 parser](https://github.com/anomalyco/blood/blob/v0.0.28/compiler/syntax/parse.blood)
and the [Hemoglobin code generator](src/). Both are written in Blood.
The compiler parses source, checks types, query schemas and write permissions, then produces a separate WebAssembly module for each loop.
Once the compiler loads, you can edit offline. Source code stays in the browser.

## Getting started

Host `index.js`, `compiler.wasm` and the [licenses](licenses/) together on an HTTP server or CDN.
For cross-origin requests, enable CORS on both files. Serve them as `text/javascript` and `application/wasm`, respectively.
The npm import path is `hemoglobin-engine/compiler`.

Run this code in a browser ES module with `web/` as the site root.

```js
import { loadCompiler } from "./compiler/index.js"

const cc = await loadCompiler()
const program = cc.compile(`
@derive(System)
pub fn fly(birds: Query<(Mut<Transform>, LinearVelocity)>, dt: f32) {
    birds.each { mut p, v =>
        p.translation += v * dt
    }
}`)

const memory = new WebAssembly.Memory({ initial: 1 })
const run = program.instantiate(memory)
const data = new Float32Array(memory.buffer)
data.set([4, 6, 8], 10)
run(1, 0, 40, 0.5)
console.log(data.slice(0, 3)) // [2, 3, 4]
```

`loadCompiler()` fetches `compiler.wasm` next to the module. It also accepts a URL, a byte buffer or a compiled `WebAssembly.Module`.
Use `createCompiler(input)` to initialize synchronously from bytes or a module.

## Connecting to a world

```js
import { BloodGroup, bloodSystem, LinearVelocity, Transform } from "hemoglobin-engine"

const birds = new BloodGroup(100_000, program)
birds.data("LinearVelocity").fill(1)
birds.step(1 / 60)
console.log(birds.data("Transform").slice(0, 3))
birds.close()

const move = bloodSystem(program, { Transform, LinearVelocity }, () => [1 / 60])
world.runSystem(move) // The app created this world.
```

`BloodGroup` keeps a fixed set of rows in WASM memory. Between steps, `group.replace(cc.compile(newText))`
checks signature compatibility and replaces the system. If an exception occurs, the previous system stays active.
`bloodSystem` works with a regular `World` and the scheduler. In this case the adapter copies matching rows into separate
memory and writes mutable components back.

For multiple independent queries, pass the entire result of `cc.compileQueries(source)` to `bloodSystem`.
Each query has its own row count. Write one `.each` loop per query, in declaration order.
Scalar parameters follow the queries and are shared by all loops.

```blood
@derive(System)
pub fn tick(
    birds: Query<(Mut<Transform>, LinearVelocity)>,
    cells: Query<Mut<Vec2i>>,
    dt: f32
) {
    birds.each { mut p, v => p.translation = p.translation.add(v.scale(dt)) }
    cells.each { mut cell => cell = cell.add(Vec2i.new(1, -1)) }
}
```

When binding vector components to a world, use mappings such as `{ Vec2i: Vec2i.component }`.

## Components and operations

Declare a schema in the source or pass it as the second argument to `compile` or `compileQueries`.
If you use both, the field names, order and types must match.

```blood
@derive(Component)
struct Walker { x: f32, y: f32 }

@derive(Component)
struct Move { x: f32, y: f32 }

@derive(System)
pub fn travel(rows: Query<(Mut<Walker>, Move)>, dt: f32) {
    rows.each { mut p, v =>
        let step = v.scale(dt)
        p.x += step.x
        p.y += step.y * 2.0
    }
}
```

```js
const options = {
    components: {
        Walker: ["x", "y"],
        Move: ["x", "y"],
        Grid: { fields: ["x", "y"], kind: "i32" },
    },
}
```

- Each component contains either all `f32` or all `i32` fields. Built-in schemas cover `Transform`, `LinearVelocity`,
  `LinearRotation`, `Position`, `Velocity` and six vector types. `Transform` exposes `translation`, `rotation`, `scale`
  and the flat fields `x y z qx qy qz qw sx sy sz`.
- A record with fields `x y`, `x y z` or `x y z w` can be used as a vector.
  The compiler supports `Vec2`, `Vec3`, `Vec4`, `Vec2i`, `Vec3i`, `Vec4i`, their `.new(...)` constructors
  and literals such as `Vec3 { x: 1.0 }`.
- Vectors support `.add`, `.sub`, `.mul`, `.scale` and `.dot`. Three-component vectors also support `.cross`.
  Floating-point vectors support `.div`, `.length` and `.length_squared`.
  The browser profile also accepts `+`, `-`, `*`, `/` and compound assignments.
  Integer operations retain the low 32 bits. Integer division is unsupported.
- The compiler emits WASM SIMD128 operations on `f32x4` and `i32x4`. A row occupies exactly 8, 12 or 16 bytes.
  Unused lanes never read adjacent rows or contribute to sums. Scalar expressions use scalar instructions.
- The language subset includes `let`, assignments, comparisons, `if` / `else`, logical operations, arithmetic
  and `f32` methods for absolute value, rounding, square root and clamping.
  Division by zero and square roots of negative numbers follow WASM floating-point rules.

## Format and limitations

`program.name` holds the function name. `params` lists the `f32` parameter names.
`columns` lists column descriptors in order, with `type`, `write`, `fields`, `stride` and an optional `kind: "i32"`.
An omitted `kind` means `f32`. Strides are in bytes. Each column holds consecutive records of one component,
in matching entity order. Fields are contiguous within a record.

`program.instantiate(memory)` returns `run(count, ...columnByteOffsets, ...f32Values)`.
It checks bounds, alignment, overlapping mutable columns and finite parameter values.
`program.bytes` and `program.module` expose the module directly. Its only import is `env.memory` and it exports `run`.
Calling the export directly bypasses the JS checks.

The ECS profile accepts one `@derive(System)` function per source file. The code generator validates and expands queries.
It does not implement full Blood semantics, the standard library, custom derives, arbitrary calls, resources, filters or commands.
Every loop must write to `Mut<T>` through a `mut` binding. Limits are 16 KiB of UTF-8 source, 64 KiB of schemas and 512 KiB of output.
Expression depth and block nesting are bounded. A `CompileError` reports one-based `line` and `column`,
a zero-based UTF-16 `offset` and a zero-based UTF-8 `byteOffset`.

For untrusted code, use a Web Worker to enforce compilation time limits.
Isolate mod memory from the rest of the world and validate values before writing them into the game.
Use a trusted compiler build.

## Testing and rebuilding

Tests require only Node.js. Rebuild after editing `src/*.blood.in`.
You need Blood 0.0.28, Clang targeting wasm32 and wasm-ld. If the linker is missing from PATH,
set `BLOOD_WASM_LD` to its absolute path. Run these commands from the repository root.

```sh
node --test web/compiler/test.mjs
work=$(mktemp -d)
curl -fLsS https://codeload.github.com/anomalyco/blood/tar.gz/refs/tags/v0.0.28 -o "$work/blood.tar.gz"
tar -xzf "$work/blood.tar.gz" -C "$work"
node web/compiler/build.mjs "$work/blood-0.0.28"
node --test web/compiler/test.mjs
```

The script copies the [Blood sources](https://github.com/anomalyco/blood/tree/c3b7430d145ebedb7248e0b92a86780d14c8c211)
into a temporary directory, adds the profile files and builds `blood.browser_compile` with
`--target wasm32-unknown-unknown --emit cdylib --release`.
Before replacing the file, it verifies that the module has no imports and can update two rows.
The Blood compiler uses the [MIT license](licenses/LICENSE).
