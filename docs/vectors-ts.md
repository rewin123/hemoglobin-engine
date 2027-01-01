# Vectors in TypeScript and JavaScript

`Vec3` is both a type and a function. It returns a plain `{ x, y, z }` object
with mutable fields. The methods on `Vec3` accept objects with the same
shape, including coordinates from `Transform` and rows of `LinearVelocity`.

```ts
import { Vec2i, Vec3, Vec4, Transform, LinearVelocity } from "hemoglobin-engine"

const origin: Vec3 = { x: 1, y: 0, z: -1 }
const velocity = Vec3(4, 0, 2)
const end = Vec3.add(origin, Vec3.scale(velocity, 0.5))
console.log(end) // { x: 3, y: 0, z: 0 }

const pose = Transform({ translation: end, rotation: Vec4(0, 0, 0, 1) })
const speed = LinearVelocity(velocity)
const tile = Vec2i(7, -3)
```

## Formats and arithmetic

| Fields | Floating point | Signed integers | ECS row size |
| --- | --- | --- | --- |
| `x, y` | `Vec2` | `Vec2i` | 8 bytes |
| `x, y, z` | `Vec3` | `Vec3i` | 12 bytes |
| `x, y, z, w` | `Vec4` | `Vec4i` | 16 bytes |

All six functions fill omitted coordinates with zeros. Each provides
`add(a, b)`, `sub(a, b)`, and `mul(a, b)` for component-wise operations,
`scale(a, k)` for scalar multiplication, and `dot(a, b)` for the dot product.
`Vec3` and `Vec3i` also support the cross product `cross(a, b)`. Operations
leave the inputs unchanged and return a new object or a number.

Floating-point coordinates and intermediate results round to `f32`. The
integer functions accept safe JavaScript integers (`Number.isSafeInteger`).
They convert inputs and results to signed `i32`, wrapping modulo 2³².
For example, `Vec2i(0xffffffff, 0).x` is `-1`. Inserting a plain object
directly into the ECS runs the component's field checks. An `i32` field
requires an integer from −2³¹ through 2³¹−1. An `f32` field must remain
finite after rounding.

## Using a vector component in a Blood system

`Vec3.component` is a standalone component type. It can live on the same
entity as `LinearVelocity`. The fields have the same names and use independent
storage. The following example doubles cell coordinates with the built-in
compiler for the Blood browser profile.

```ts
import { Vec2i, bloodSystem, createWorld } from "hemoglobin-engine"
import { loadCompiler } from "hemoglobin-engine/compiler"

const compiler = await loadCompiler()
const program = compiler.compile(`
@derive(System)
pub fn expand(rows: Query<Mut<Vec2i>>) {
    rows.each { mut tile =>
        tile = tile.add(tile)
    }
}`)
const expand = bloodSystem(program, { Vec2i: Vec2i.component })
const world = await createWorld()
try {
    const id = world.spawn(Vec2i.component(Vec2i(7, -3)))
    world.runSystem(expand)
    console.log(world.get(id, Vec2i.component)) // { x: 14, y: -6 }
} finally {
    world.close()
}
```

## Where SIMD runs

The first call to an arithmetic method synchronously instantiates an
embedded WebAssembly SIMD128 module in JS. There is no separate file to
download. The module processes four coordinates per instruction, padding
short vectors with zeros. The dot product sums the results from left to right.
The environment must support WebAssembly SIMD128 and allow WASM compilation.

Calling a method from JS includes the cost of writing the arguments and
reading the result. For bulk updates, compile the whole loop into a system.
`bloodSystem` binds the system to a world query and copies matching rows
into a buffer for the duration of the call. With fixed group membership,
`BloodGroup` can keep the columns in WASM memory between ticks.

## Verifying the kernel

The repository includes the [generated module](../web/src/vectors-wasm.ts).
After editing the [C source](../web/bridge/vectors.c), regenerate it from
the repository root with `node web/bridge/vectors.mjs`. This requires Clang
with the wasm32 target and wasm-ld. Set `WASM_CC` to specify the Clang path.
Pass an argument to the generator to write a binary for inspection with
WABT's `wasm-objdump`.

```sh
node web/bridge/vectors.mjs /tmp/hb-vectors.wasm
wasm-objdump -d /tmp/hb-vectors.wasm | grep -E 'f32x4|i32x4|i8x16.shuffle'
```
