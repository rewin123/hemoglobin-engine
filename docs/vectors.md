# Blood vectors and SIMD

A ship moves by `velocity × dt` each tick. Updating its position takes two
vector operations. Integer vectors can address blocks on a map.

```blood
let origin = hb.Vec3.new(1.0, 0.0, -1.0)
let velocity = hb.Vec3.new(4.0, 0.0, 2.0)
let end = origin.add(velocity.scale(0.5))
assert end.x == 3.0 && end.y == 0.0 && end.z == 0.0

let cell = hb.Vec3i.new(1, 2, 3)
let index = cell.dot(hb.Vec3i.new(1, 16, 256))
assert index == 801
```

Run the [example with a map width argument](../examples/vectors.blood)
with `blood run hb.vectors_example.main -- 16`.
See the separate [TypeScript, JavaScript, and browser compiler examples](vectors-ts.md).

## Storage and types

| Fields | `f32` coordinates | `i32` coordinates | Size |
|---|---|---|---|
| `x, y` | `Vec2` | `Vec2i` | 8 bytes |
| `x, y, z` | `Vec3` | `Vec3i` | 12 bytes |
| `x, y, z, w` | `Vec4` | `Vec4i` | 16 bytes |

All six types have a `new` constructor that takes every coordinate.
A literal such as `hb.Vec3 { y: 1.0 }` fills omitted coordinates with zeros.
Integer vectors support equality and hashing.

A vector can serve as an ECS component or as a field of another component.
Here, `Vec3` stores an offset independently of `Transform.translation` and
`LinearVelocity`, even though all three values contain three numbers each.

```blood
let world = hb.World.new()
defer hb.World.close(move world)
let e = world.spawn((
    hb.Transform.from_xyz(4.0, 5.0, 6.0),
    hb.LinearVelocity { x: 2.0 },
    hb.Vec3 { y: 1.0 },
))
let .Some(offset) = world.get<hb.Vec3>(e) else { return }
assert offset.y == 1.0
```

## Operations

| Call | Result |
|---|---|
| `a.add(b)`, `a.sub(b)`, `a.mul(b)` | Component-wise addition, subtraction, and multiplication |
| `a.scale(k)` | A vector scaled by a scalar of the coordinate type |
| `a.dot(b)` | Dot product |
| `a.cross(b)` | Cross product for `Vec3` and `Vec3i` |
| `a.div(b)` | Component-wise division for `f32` vectors |
| `a.length_squared()`, `a.length()` | Squared length and length for `f32` vectors |

Operations return new values. Integer arithmetic wraps modulo 2³², including
the intermediate products and sum in `dot`. For example,
`Vec2i.new(2147483647, 2147483647).dot(Vec2i.new(1, 1))` returns `-2`.
For `f32`, products round to single precision and accumulate from left
to right. The sum includes only the vector's coordinates, so
`dot((-0, -0), (1, 1))` preserves negative zero.

## Verifying SIMD

The [implementation](../src/systems/vectors.blood) uses `std.simd.f32x4` and
`std.simd.i32x4` through the `FloatVector` and `IntVector` traits. Loading a
vector into a four-lane register fills unused lanes with zeros. Stores write
only the vector's fields. This keeps `Transform` at 40 bytes and
[`GlobalTransform`](showcase/hierarchy.md) at 48 bytes. SIMD processes the
coordinates of a single vector in parallel. The actual speedup depends on
the workload and the cost of packing the lanes.

[Linear motion](../src/systems/transform.blood) uses `scale`, `add`, and
`length`. The world matrix calculation multiplies each axis by the corresponding
coordinate and adds the results. Game systems can use the same operations.

On x86-64 Linux with Blood 0.0.28, inspect the instructions in two example
functions with the following command. It targets x86-64-v3.

```sh
BLOOD_CPU=x86-64-v3 blood build hb.vectors_example.main --release --symbols -o /tmp/hb-vectors
objdump -d /tmp/hb-vectors |
    sed -n '/<.*vectors_example\.advance.*>:/,/^$/p; /<.*vectors_example\.linear_index.*>:/,/^$/p' |
    grep -E 'advance|linear_index|vmulps|vaddps|vpmulld|vpaddd'
```

In the tested build, `advance` contains `vmulps` and `vaddps`, and
`linear_index` contains `vpmulld` and `vpaddd`. Different architectures or
optimization settings may produce other instructions.

The browser build of `hb.wasm` requires WebAssembly SIMD128. After running
`npm run build` in `web`, look for `f32x4.mul` and `f32x4.add` in the movement
code. Run this command from the repository root with `llvm-objdump` on PATH.

```sh
llvm-objdump -d web/dist/hb.wasm | grep -E 'f32x4\.(mul|add)'
```

Run `blood test` to check [vector sizes, coordinate order, signed zero,
overflow, and ECS pool isolation](../src/systems/vectors_tests.blood).
