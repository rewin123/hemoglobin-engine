# Relationships and world coordinates

In [Cloud Quarry](voxel.md), swinging the pickaxe changes the wrist's local
rotation. The fingers, handle, and blade get their world matrices from a
shared hierarchy through `ChildOf` and `GlobalTransform`. The
[hand and tool implementation](../../web/examples/showcase/voxel.js) uses
the same mechanism as the rotating hub and four blades below. The blades
keep their radius and symmetry as the hub turns.

```ts
import { createWorld, Transform, ChildOf, GlobalTransform, propagateTransforms } from "hemoglobin-engine"

const world = await createWorld()
const hub = world.spawn(Transform())
const blades = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([x, y]) =>
    world.spawn(Transform({ x, y }), ChildOf(hub)))

world.insert(hub, Transform({ rz: Math.PI / 2 }))
world.runSystem(propagateTransforms)
for (const blade of blades) {
    const g = world.get(blade, GlobalTransform)!
    console.log(g.x, g.y)
}
world.close()
```

In Blood, a regular world is enough to run the same pass.

```blood
let world = hb.World.new()
defer hb.World.close(move world)
let hub = world.spawn(hb.Transform { rotation: hb.Quat { z: 0.70710678, w: 0.70710678 } })
let blade = world.spawn((hb.Transform.from_xyz(1.0, 0.0, 0.0), hb.ChildOf { parent: hub }))
world.update_global_transforms()
let .Some(g) = world.get<hb.GlobalTransform>(blade) else { return }
assert (g.translation.y - 1.0).abs() < 0.00001
```

## Operations

| Action | Blood | TypeScript |
|---|---|---|
| Set a parent at spawn | `ChildOf { parent: hub }` or `Parent { entity: hub }` | `ChildOf(hub)` or `Parent(hub)` |
| Change the parent | `world.set_parent(blade, hub)` | `world.setParent(blade, hub)` |
| Get the parent | `world.parent(blade)` | `world.parent(blade)` |
| Get a snapshot of the children | `world.children(hub)` | `world.children(hub)` |
| Remove the parent | `world.remove_parent(blade)` | `world.removeParent(blade)` |
| Transform a point into world space | `g.transform_point(point)` | `transformPoint(g, point)` |
| Register with App | `app.add(hb.HierarchyPlugin {})` | `app.add(HierarchyPlugin)` |

A child has at most one `ChildOf` component. The world maintains `Children`
in attachment order and removes this reverse component when the last child
detaches. In Blood, queries can read `ChildOf.parent` and `Children.entities`.
The web tables store `ChildOf.parentIndex` and `Children.count`. Use
`world.parent` and `world.children` to retrieve full handles. Numeric indices
can be reused. In Blood, handles are valid only in the world that created them.

Queries can read and filter on either side of the relationship. Both sides
are read-only. A Blood query requesting mutable access visits no rows.
TypeScript rejects the request immediately in `Mut`. Inserting `ChildOf`
through `world.insert` runs the same checks as changing a parent. A cycle,
self-reference, or stale handle returns `false` and leaves the old relationship
intact. Setting the same parent again succeeds. Inside systems, the matching
`Commands` methods queue these changes. An invalid relationship at spawn
leaves the entity without a parent.

Reparenting preserves local coordinates. `despawn` detaches direct children
and keeps their subtrees intact. A grouping node without a `Transform` passes
the ancestor's matrix down the tree without receiving a `GlobalTransform`
of its own. Removing `Transform` clears the world matrix on the next pass.

## Math and frame order

In `App`, the plugin registers `propagate_transforms` / `propagateTransforms`
in `PostUpdate`. Movement can stay in `Update`. If both systems share a stage,
declare their dependency explicitly. Changes made in `Last` reach world
coordinates on the next pass. Without the plugin, the game chooses when
to run propagation.

An iterative traversal computes
`global = parentGlobal × translation × rotation × scale`.
Rotation uses a unit quaternion. Four columns of three numbers each preserve
the shear that can arise from combining rotation with nonuniform scale.
Blood stores `x_axis, y_axis, z_axis, translation`. TypeScript stores
`xx, xy, xz`, `yx, yy, yz`, `zx, zy, zz`, and `x, y, z`. The browser pass
computes matrices in JS and writes the modified rows to WASM in a single
batch. Both implementations exclude unchanged matrices from
`Changed<GlobalTransform>`.

Three.js reads `frame.globalTransforms` and falls back to the local `Transform`
when the matrix is missing. When shear is present, the integration temporarily
disables automatic matrix composition in Three.js. If `ThreeSync` disables
individual channels, only the enabled parts of the decomposed transform apply.
Exact shear requires all three channels.

## Verification

The [Blood example](../../examples/hierarchy.blood) and
[TypeScript example](../../web/examples/hierarchy.ts) move a car and compute
the headlight's world position. After half a second, its X coordinate is 13.

```sh
blood run hb.hierarchy_example.main
cd web
npm run build
node examples/hierarchy.ts
node --test test/hierarchy.test.mjs
```

Tests cover a 1,025-node chain, reverse creation order, reparenting, cycle
rejection, removal, slot reuse, a full windmill rotation, and matrices in
a nested Three.js scene.
