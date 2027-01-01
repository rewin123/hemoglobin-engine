# Hemoglobin Engine for TypeScript and JavaScript

The world registers component types on first use and stores components in WebAssembly.
Run TS or JS systems individually, through a `Schedule` or through an `App`.
Define new components entirely in your game code.

## Blood editor in the browser

[Demo sources](examples/showcase/) · [Compiler reference](compiler/README.md) · [Vectors](../docs/vectors-ts.md) · [Hierarchies](../docs/showcase/hierarchy.md)

A static site needs the built `dist/`, `compiler/` and `examples/showcase/` directories.
Open `examples/showcase/index.html` over HTTP. To use your own CDN, upload these directories
and point the import map at absolute URLs. Enable CORS for the game's origin and serve JS and MJS
as `text/javascript` and WASM as `application/wasm`. WASM files resolve relative to the importing module.

To publish a standalone static site, run `npm run build` followed by
`node tools/showcase.mjs /path/to/empty/directory` from `web`. Upload the directory contents to your host.
Relative links also work under a subdirectory. [Try the live demo](https://hemoglobin-engine.aloftlens128.chatgpt.site/).

Cloud Quarry requires WebGL 2. In Murmuration, select **Edit Blood**, **20× flight** and **Compile & run** to speed up the flock.
In Metro Tide, press **Meteor** to trigger an impact. In Low Orbit, choose **Breach**, **Seal airlock**, **Mods** and **Rapid Patch**.
Watch the gauge next to the breach as pressure recovers.

This minimal HTML file goes at the root of the static package.

```html
<script type="importmap">
{
  "imports": {
    "hemoglobin-engine": "./dist/index.js",
    "hemoglobin-engine/compiler": "./compiler/index.js"
  }
}
</script>
<script type="module">
import { createWorld, Transform, LinearVelocity, bloodSystem } from "hemoglobin-engine"
import { loadCompiler } from "hemoglobin-engine/compiler"

const cc = await loadCompiler()
const fly = cc.compile(`
@derive(System)
pub fn fly(birds: Query<(Mut<Transform>, LinearVelocity)>, dt: f32) {
    birds.each { mut p, v => p.translation += v * dt }
}`)

const world = await createWorld()
const bird = world.spawn(Transform(), LinearVelocity({ x: 2 }))
world.runSystem(bloodSystem(fly, { Transform, LinearVelocity }, () => [0.5]))
console.log(world.get(bird, Transform).x) // 1
world.close()
</script>
```

`bloodSystem` also accepts `cc.compileQueries(source)` for multiple queries.
For each loop the regular world selects matching entities, copies their data to separate memory
and takes back the writable columns. `Schedule` sees these access declarations.
The [tests](test/blood.test.mjs) include queries matching different sets of entities.

For a fixed set of rows, use `new BloodGroup(count, fly)`. Fill the columns through `group.data("Transform")`
and `group.data("LinearVelocity")`. Each column holds consecutive rows of numbers initialized to zero.
Set the quaternion and scale explicitly. `group.step(dt)` operates directly on these columns in WASM memory.
`group.replace(cc.compile(nextSource))` checks the signature and swaps the implementation while preserving the arrays.
Call `group.close()` when finished.

Enable automatic world matrix updates with `app.add(HierarchyPlugin)`. Spawn a child with `ChildOf(parent)`
and its local `Transform`. The child gains a `GlobalTransform` during `PostUpdate`.
From `web`, run `node examples/hierarchy.ts` in a version of Node.js with TS support.
After building, run `node tools/offline.mjs /tmp/Hemoglobin-Showcase.html` to package the demo as a single offline HTML file.

## Running the prebuilt package

Install the local archive in an ES module project. The core package has no runtime dependencies.
Use plain JavaScript or TypeScript without decorators, compiler plugins or a separate bundler.

```sh
npm install ./hemoglobin-engine-0.9.0.tgz
```

```ts
import { Mut, Query, Without, component, createWorld, i32, system } from "hemoglobin-engine"

const Health = component({ hp: i32 })
const Regen = component({ amount: i32 })
const Frozen = component({})

const heal = system({
    heroes: Query(Mut(Health), Regen, Without(Frozen)),
    all: Query(Health),
}, ({ heroes, all }) => {
    for (const [health, regen] of heroes) health.hp += regen.amount
    let total = 0
    for (const [health] of all) total += health.hp
    return total
})

const world = await createWorld()
try {
    const hero = world.spawn(Health({ hp: 80 }), Regen({ amount: 5 }))
    world.spawn(Health({ hp: 25 }), Regen({ amount: 2 }), Frozen({}))
    const total = world.runSystem(heal)
    console.log({ hp: world.get(hero, Health)?.hp, total }) // { hp: 85, total: 110 }
} finally {
    world.close()
}
```

With Node.js 24, save the example as `app.ts` in your project root and run `node app.ts`.
You can copy the complete file from `node_modules/hemoglobin-engine/examples/health.ts`.

## App and plugins

`await App.new()` creates an application and its world. `App.new(source)` accepts the same WASM source as `createWorld`.
Use `new App(world)` with an existing world. In both cases, `app.close()` releases the world and its workers.

```ts
import {
    App, Commands, Mut, Query, Res, ResMut, Startup, Update,
    component, f32, plugin, resource, system, u32,
} from "hemoglobin-engine"

const Race = resource({ distance: f32(0), laps: u32(0) })
const Speed = resource({ value: f32 })
const Position = component({ x: f32(0) })

const setupScene = system(Commands, commands => {
    commands.spawn(Position())
})

const move = system({
    cars: Query(Mut(Position)),
    speed: Res(Speed),
    race: ResMut(Race),
}, ({ cars, speed, race }) => {
    for (const [pos] of cars) pos.x += speed.value
    race.distance += speed.value
})

const SpeedPlugin = plugin((app, value: number) => {
    app.addResource(Speed({ value }))
})

const FlightPlugin = plugin(app => {
    app.addResource(Race())
    app.add(SpeedPlugin(3))
    app.addSystem(Startup, setupScene)
    app.addSystem(Update, move)
})

const app = await App.new()
try {
    app.add(FlightPlugin)
    await app.update()
    await app.update()
    console.log(app.world.getResource(Race)) // { distance: 6, laps: 0 }
} finally {
    app.close()
}
```

`plugin(app => …)` creates a plugin you can pass directly to `app.add`.
Adding parameters after `app` creates a factory. Each `plugin` declaration has its own key.
When added multiple times to the same `App`, the first instance supplies the settings.
Class plugins and objects with `build(app)` are also supported.

`app.add(plugin)` immediately calls the synchronous `build(app)` method. For a factory returning objects,
provide a stable `name` to identify repeated calls as the same plugin. Otherwise the engine identifies
the plugin by class or by object reference for plain objects. `app.hasPlugin(plugin)` checks the same key.
Plugins may add other plugins. If `build` fails, close the app and create another, since the plugin may already have modified the world.

Register plugins and systems before starting. `await app.run()` runs one frame.
In your own game loop, call `await app.update()` once per frame.

1. Before the first frame, `PreStartup`, `Startup` and `PostStartup` run once.
2. Every frame runs `First`, `PreUpdate`, `Update`, `PostUpdate` and `Last`.

With [rendering](#threejs-and-ecs) enabled, `Extract`, `Render` and `Present` follow `Last`.
Each stage uses a [Schedule](#schedule). Within a stage, use `before` and `after` to order systems from different plugins
and run independent systems on workers. The app checks all dependencies before the first system call.
The world remains busy until the frame ends. If a system fails, completed startup stages stay complete.
The next call retries the unfinished startup stage.

See the [two-plugin example](examples/app.ts) and [Canvas game loop](examples/orbits.js).

## Resources and commands

A resource holds one value per world, accessible by type to all systems.
It takes no entity slot and never appears in `Query`. Two `resource` declarations with identical schemas define independent types.
In the web package, the JS `World` owns resources, validates them as flat scalar data just like components and releases them on close.

| Call | Result |
|---|---|
| `app.addResource(Race())` | Adds or replaces a resource during app setup |
| `world.insertResource(Race({ laps: 1 }))` | Adds or replaces a resource between system runs |
| `world.hasResource(Race)` | Checks whether the resource is present |
| `world.getResource(Race)` | Returns a read-only snapshot or `undefined` |
| `world.removeResource(Race)` | Removes the resource and returns its previous snapshot or `undefined` |

In a system, use `Res(Race)` for reads or `ResMut(Race)` for writes. Each supplies one object with fields.
Combine them with any number of positional or named queries. A missing resource causes an error before the callback runs.
Request a mutable resource only once. An exception or invalid data discards the system's changes and queued commands.

`Schedule` permits parallel reads. Writes exclude other access to that resource.
Use `after` or `before` for a particular execution order. Workers receive a copy of the data.
On success, the engine publishes `ResMut` changes together with component changes.

For structural changes inside a system, use `Commands`. The methods `spawn(...items)`, `insert(entity, ...items)`,
`remove(entity, type)` and `despawn(entity)` queue operations. The engine applies them in call order after the system succeeds,
before dependent systems start. `commands.spawn` returns nothing. Query the spawned entities in a subsequent system.
Systems with `Commands` run exclusively on the world's owner thread.

```ts
const car = bundle((x: number) => [Position({ x }), Velocity({ dx: 1 })])
const spawnTrack = system({ commands: Commands }, ({ commands }) => {
    commands.spawn(car(0))
    commands.spawn(car(10))
})
```

`bundle` combines components and other bundles. You can also pass a bundle to `world.spawn`.
See the [runnable example](examples/resources.ts) and the [game plugin](examples/solar/game.js)
with separate motion, collision and camera systems.

## Running in a browser without a bundler

Place `dist` and `examples` side by side on a static HTTP server. The page `examples/index.html`
loads `../dist/index.js` as an ES module and draws orbits on a canvas. Click the canvas to add a satellite.
To test locally, run `python3 -m http.server 3000 --bind 127.0.0.1` from the parent directory
and open the [example](http://127.0.0.1:3000/examples/index.html).

By default `await createWorld()` looks for `hb.wasm` next to the module. If your bundler moves it, call
`await createWorld(new URL("/hb.wasm", location.href))`. Raw bytes and a compiled `WebAssembly.Module` also work.
For multiple worlds, compile once and call `new World(module)` for each world. Each owns a separate WASM instance.

## Native Blood components

```ts
import { createWorld, DeltaTime, Transform, LinearVelocity, LinearRotation, linearMotion } from "hemoglobin-engine"

const world = await createWorld()
try {
    const ship = world.spawn(
        Transform({ translation: { y: 1 }, scale: { x: 2 } }),
        LinearVelocity({ z: -8 }),
        LinearRotation({ y: 1 }),
    )
    world.insertResource(DeltaTime({ seconds: 0.5 }))
    world.runSystem(linearMotion)
    const pose = world.get(ship, Transform)!
    console.log(pose.translation.z, pose.rotation.y) // -4, ~0.2474
} finally {
    world.close()
}
```

Position and scale use `Vec3`. A `Quat` stores local rotation in x, y, z, w order.
Writes normalize the quaternion and reject a zero quaternion. Access position with `pose.x` or `pose.translation.x`.
Use `sx/sy/sz` for scale, `qx/qy/qz/qw` for quaternion components and `rx/ry/rz` for XYZ Euler angles in radians.
The angles come from the quaternion, so a full revolution can return the angle to zero.
The shorthand `Transform({ x: 1, ry: 0.3 })` still works.

`LinearVelocity({ x, y, z })` specifies units per second along the parent axes.
`LinearVolcity` is an alias for the same type. `LinearRotation({ x, y, z })` specifies the local axis and angular speed in radians per second.
Either velocity can be used alone. The entity must have a `Transform`.
The system skips nonpositive time steps. Add a `DeltaTime` resource and update it before each frame.
In the [App example](examples/transform.ts), use `app.addSystem(Update, linearMotion.after(accelerate))`.
The system declares its accesses to the scheduler and makes one WASM call on the world thread without transferring rows through JS.
It does not support `.inWorker()`.

Use ordinary queries such as `Query(Mut(Transform), LinearVelocity)` and filters in your JS systems.
For local iteration, the adapter gets entity indices and reads visited records directly from WASM memory.
Row snapshots remain independent JS objects. The adapter validates `Mut` changes before publishing them to the same pool.
Blood receives the affected slot numbers for change tracking. This avoids copying the entire column.
A user system explicitly assigned to a worker receives copies of selected rows.
A custom `component({ x: f32, y: f32, z: f32 })` is a distinct type even when every field matches `LinearVelocity`.

## Three.js and ECS

Both games require a browser with WebGL 2. From `web/` run `npm ci`, `npm run build` and `python3 -m http.server 3000 --bind 127.0.0.1`.

### Penguin Drift

[Start downhill](http://127.0.0.1:3000/examples/penguin-drift/) and gather a flock.
Green numbers show how many friends you can pick up. Snow walls break on impact, while red barriers cost you followers.
Yellow ramps launch the penguins automatically. Your score is the number of penguins that reach the ocean.
The browser saves your best score.

Steer with the arrow keys, A/D or a mouse drag. Press Space to jump and Esc or P to pause.
On a phone, drag to steer and tap the arrow at the bottom right to jump.

[DriftPlugin](examples/penguin-drift/game.js) uses the `Input` and `Run` resources.
`steer` moves the leader. Then `gates` adds and removes followers through `Commands`.
`flock` sees the updated membership and looks up neighbors in a spatial grid.
[Tests](test/penguin-drift.test.mjs) cover a 576-penguin run, collisions, pausing and restarting without WebGL.

The [rendering system](examples/penguin-drift/main.js) installs `ThreeRenderPlugin` and uses its scene and camera.
The [flock](examples/penguin-drift/piste.js) shares geometry and uses per-instance matrices.
Code generates all models and scenery. The interface uses [Nunito](examples/penguin-drift/Nunito-OFL.txt)
and the logo uses [Lilita One](examples/penguin-drift/Lilita-OFL.txt).

### Solar Flight

[Launch the game](http://127.0.0.1:3000/examples/solar/). The page loads local Three.js via an import map.
Steer with the arrow keys, A/D or touch. Space starts the run and toggles pause.
Consecutive rings increase the multiplier up to five. Three hits end the run.

The [game logic](examples/solar/game.js) also runs headlessly in Node.js.
The [renderer](examples/solar/main.js) uses the ECS camera and lighting, custom [models and particles](examples/solar/models.js)
and [sky and track shaders](examples/solar/landscape.js).
Rendering runs on the main thread. This backend is unavailable in native Blood.

### Adding Three.js to your game

The core module works independently of Three.js. To use `hemoglobin-engine/three`,
install a compatible library version. For TypeScript, install its types too.

```sh
npm install three@0.188.0
npm install -D @types/three@0.188.0
```

The [full example](examples/three.ts) rotates an object with a custom `Spin` component.
This version renders one frame. Set the canvas size in CSS.

```ts
import { App, Render, Transform, system } from "hemoglobin-engine"
import { THREE, ThreeRenderPlugin, ThreeSync, getThree, getThreeSystems } from "hemoglobin-engine/three"

const app = await App.new()
app.add(ThreeRenderPlugin({ canvas: document.querySelector("canvas")! }))
const three = getThree(app)
const hero = app.world.spawn(Transform({ x: 0.5 }), ThreeSync({ rotation: false }))
const cube = three.attach(hero, new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshNormalMaterial()))
three.scene.background = new THREE.Color(0x17152d)

app.addSystem(Render, system(() => {
    cube.rotation.y = 0.6
}).after(getThreeSystems(app).transforms))

three.onDispose(() => {
    cube.geometry.dispose()
    cube.material.dispose()
})
await app.run()
// Call app.close() when you are done.
```

`THREE` re-exports the installed `three` module. `getThree(app)` exposes the actual `WebGLRenderer`, `Scene` and `Camera`.
Supply your own instances when installing the plugin or pass constructor options in `parameters`.
Add arbitrary trees with `scene.add` and use `ShaderMaterial`, `InstancedMesh`, `Raycaster` and addons from `three/addons/...`.
For postprocessing, override the draw call with `three.draw = () => composer.render()`.
Both `draw` and `render` can return a Promise. The app waits for it before ending the frame.

### Controlling systems

Three stages follow `Last`. `Extract` takes a complete snapshot of the renderer's data from WASM.
`Render` synchronizes objects and runs user systems. `Present` invokes the backend.
Update scene components before `Extract` to affect the current frame. During `Render`, call `getRenderFrame(app)`.

| Key in `getThreeSystems(app)` | Default behavior |
|---|---|
| `objects` | Creates objects from `Mesh` and `Material` and keeps them between frames |
| `cameras` | Selects the active perspective `Camera` with the highest `priority`. `fov` is in degrees |
| `lights` | Applies `Light` for `LightKind.Ambient`, `Directional`, `Point` or `Spot`. Directional lights face local −Z |
| `transforms` | Applies position, quaternion and scale from the local `Transform` |
| `visibility` | Copies `Visibility.visible` |
| `resize` | Uses CSS dimensions and `pixelRatio` when `autoResize` is on. Supply `onResize` or call `three.resize(w, h, ratio)` manually |

- Pass `systems: { cameras: false, transforms: mySystem }` to `ThreeRenderPlugin` to disable camera selection
  and replace transform synchronization. With `systems: false` only drawing remains.
  Add individual systems using `ThreeSystemsPlugin()` before the first frame.
- During `Render`, use `before` and `after` to order custom systems relative to enabled systems.
  Explicitly order systems that share JS objects. The scheduler infers component access only from queries.
- `ThreeSync` controls an individual entity. Set any of `position`, `rotation`, `scale` or `visibility` to `false`.
  The engine leaves a property untouched when its corresponding component is missing.
- Use `three.attach(entity, object)`, `getObject` and `detach` to manage your own objects.
  Binding preserves the existing parent. Each entity has one root object and the Three.js tree can have any depth.
  Despawning removes the binding on the next frame. Entity generations distinguish reused indices.
- For automatic creation, call `three.geometries.set(1, geometry)` and `three.materials.set(2, material)`, then spawn an entity
  with `Mesh({ id: 1 })` and `Material({ id: 2 })`. Without `Material`, the key defaults to 0.
  The object appears when both resources are available. For loaded models and groups, set
  `three.createObject = (entity, meshId, materialId) => ...`. This factory takes precedence over resource maps.
  Explicit bindings take precedence over the factory.
- Detaching calls `releaseObject(object, entity)`. The game owns shared geometry, materials, textures,
  custom objects and any externally supplied renderer. Register cleanup with `three.onDispose(fn)`.
  Automatic resizing defaults to off when you supply the renderer.

### Replacing the backend

`ThreeRenderPlugin` installs `RenderPlugin()` automatically. You can also install it separately for another backend.
With the plugin installed, call `setRenderBackend` from the core module before startup or between frames.

```ts
setRenderBackend(app, {
    render(frame) {
        for (const [entity, mesh] of frame.meshes) {
            console.log(frame.index, mesh.id, frame.transforms.get(entity))
        }
    },
})
```

Switching calls `dispose()` on the previous backend. Pass `undefined` to disable output.
Simulation entities and systems stay in the world. Built-in Three.js systems skip frames while another backend is active.
Custom systems using Three.js should check `getRenderBackend(app) instanceof ThreeBackend` before making calls.
GPU resources, arbitrary Three.js objects and custom shaders remain specific to their backend.

## Components

`component({ hp: i32(100), active: bool(true) })` defines defaults.
Fields without a default, such as `hp: i32`, are required. The same rules apply to `resource`.
Since version 0.7, descriptors such as `i32`, `f32` and `bool` are callable functions.
The `schema` still stores string codes such as `"i32"`.

The optional second argument to `component` supplies defaults for every field.
For example, `const Size = component({ width: f32, height: f32 }, { width: 1, height: 1 })` lets you call
`Size()` or `Size({ width: 2 })`.

Declare each type once and reuse the same function in systems and when spawning entities.
Two calls to `component` create distinct types even when their fields match.
`component({})` defines a marker. Test for a marker such as `Frozen({})` by including
`With(Frozen)` or `Without(Frozen)` in a `Query`.

| Fields | TS type | Values |
|---|---|---|
| `i32`, `u32` | `number` | Integers within the corresponding type's range |
| `f32`, `f64` | `number` | Finite numbers. Writes to `f32` round to single precision |
| `i64`, `u64` | `bigint` | Signed and unsigned 64-bit integers |
| `bool` | `boolean` | `true` or `false` |

Schemas are flat. Strings, arrays and nested objects are currently unsupported.

## Worlds and entities

| Call | Result |
|---|---|
| `world.spawn(...values)` | Creates an entity. All arguments are optional. For repeated types the last value wins |
| `world.alive(e)` | Checks whether the entity is alive in this world |
| `world.get(e, Health)` | Returns a read-only snapshot or `undefined` |
| `world.insert(e, Health({ hp: 10 }))` | Adds or replaces the component. Returns `false` for an invalid entity |
| `world.remove(e, Health)` | Returns the previous value or `undefined` |
| `world.despawn(e)` | Removes the entity and all components. Returns `false` for an invalid entity |
| `world.clearTrackers()` | Advances the change tracking baseline for all systems in this world |
| `world.close()` | Releases the state and transfer buffer. Repeated calls are safe |

Keep the entity object returned by `spawn`. Numeric indices can be reused after removal.
Stale references and references from another world cannot access the new entity.

## Queries and systems

Pass an object of queries to `system`. Its callback receives an object with the same keys, each holding an iterable result.
In the example above, `heroes` yields `[health, regen]` pairs and `all` yields `[health]` rows.
Destructure the fields in any order. For a single query, pass it directly as the first argument.

```ts
import { Mut, Query, component, f64, system } from "hemoglobin-engine"

const Position = component({ x: f64, y: f64 })
const Velocity = component({ dx: f64, dy: f64 })

const movement = system(Query(Mut(Position), Velocity), movers => {
    for (const [pos, vel] of movers) {
        pos.x += vel.dx
        pos.y += vel.dy
    }
})
```

- `world.runSystem(s)` calls the function once and returns its result, even for empty queries.
  The game determines the number of queries and components per row.
- `Query(Entity, Mut(Health), Regen, With(Player), Without(Frozen))` yields `[e, health, regen]`.
  Data arguments determine column order. Filters may go between them. Duplicate data columns of the same type cause an error.
- `Mut(T)` grants write access. A bare component `T` is read-only. Subsequent reads in the same system see changes
  to that component. Previously issued read-only snapshots keep their old values.
  You can iterate the same result multiple times within a call.
- The existing names `query`, `mut`, `entity`, chained filters and positional syntax
  `system(q1, q2, (first, second) => …)` still work.
  For example, `query(entity).changed(Health)` is equivalent to `Query(Entity, Changed(Health))`.
- During a system call, direct structural changes, closing the world and nested runs on that world are prohibited.
  To remove entities, you can collect them in an array, return the array and call `despawn` after `runSystem`.
- The callback for `world.runSystem` must finish synchronously. The engine validates all mutable values before writing them.
  If the function throws or any value fails validation, the engine discards the system's component edits.
  External JS side effects such as drawing remain visible.

## Change filters

```ts
import { Added, Changed, Entity, Mut, Query, Removed, component, i32, system } from "hemoglobin-engine"

const Health = component({ hp: i32 })
const update = system({
    added: Query(Entity, Added(Health)),
    removed: Query(Entity, Removed(Health)),
    changed: Query(Mut(Health), Changed(Health)),
}, ({ added, removed, changed }) => {
    for (const [e] of added) console.log("added", e.index)
    for (const [e] of removed) console.log("removed", e.index)
    for (const [health] of changed) health.hp += 10
})
```

The [example](examples/changes.ts) calls one system repeatedly. Keep the `system(...)` object between calls.
It remembers the last successful `world.runSystem` or `Schedule` run for each world.
The first call sees the full history since world creation. Call `world.clearTrackers()` after loading a scene
to skip initial events for all systems.

- `Added(T)` selects newly added components, including those added at spawn.
  `Changed(T)` also includes replacements through `insert` and every row yielded with `Mut(T)`,
  even if its value stayed the same.
- `Removed(T)` selects live entities that lost a component. Adding it back clears the removal marker.
  Despawning an entity clears its history.
- All conditions must hold. To filter on multiple types, use multiple markers, as in
  `Query(Entity, Changed(Health), With(Player))`. This returns only `[e]`.
  To read health, use `Query(Entity, Health, Changed(Health))`.
  To write it, use `Query(Entity, Mut(Health), Changed(Health))`.
- WASM filters rows before the system runs. A worker receives only the requested columns.
  The scheduler treats `Changed(T)` as conflicting with `Mut(T)`.
  Use `.after(writer)` on the observer to see the writer's changes in the same pass.

## Schedule

To use multiple CPU cores, export systems from a separate ES module.
`.inWorker(import.meta.url, "heal")` specifies the module and export name.
The main thread and every worker load the same file. Keep world creation and game startup in the application entry point.

```ts
// systems.ts
import { Mut, Query, component, i32, system } from "hemoglobin-engine"

export const Health = component({ hp: i32 })
export const Energy = component({ amount: i32 })
export const Regen = component({ amount: i32 })

export const heal = system({
    heroes: Query(Mut(Health), Regen),
}, ({ heroes }) => {
    for (const [hp, regen] of heroes) hp.hp += regen.amount
}).inWorker(import.meta.url, "heal")

export const recharge = system(Query(Mut(Energy), Regen), rows => {
    for (const [energy, regen] of rows) energy.amount += regen.amount
}).inWorker(import.meta.url, "recharge")
```

```ts
// main.ts
import { Changed, Query, Schedule, createWorld, system } from "hemoglobin-engine"
import { Health, Energy, Regen, heal, recharge } from "./systems.js"

const world = await createWorld()
try {
    world.spawn(Health({ hp: 80 }), Energy({ amount: 10 }), Regen({ amount: 5 }))
    world.clearTrackers()
    const report = system(Query(Health, Energy, Changed(Health)), rows => {
        for (const [health, energy] of rows) console.log(health.hp, energy.amount)
    })
    const schedule = new Schedule()
    schedule.add(report.after(heal))
    schedule.add(heal)
    schedule.add(recharge.before(report))
    await schedule.run(world) // 85 15
} finally {
    world.close()
}
```

Compile both files to ES modules or run the [example](examples/schedule.js) with `node examples/schedule.js`.
In browsers, serve the files over HTTP alongside `dist/worker.js` and the other package modules.
Node.js uses `worker_threads`. The world reuses workers until `world.close()`.

- Ordinary closures run on the main thread. Async systems can overlap during `await`.
  Use `.inWorker(...)` for parallel CPU work. `world.runSystem` always runs locally and synchronously.
- `new Schedule(n)` limits concurrent systems. The default uses `navigator.hardwareConcurrency` with a minimum of two slots.
  Use `new Schedule(1)` for sequential execution.
- Two reads of a type are compatible. `Mut` excludes concurrent reads and writes of that type across all queries.
  `With` and `Without` only check membership. Only `before` and `after` guarantee ordering. Both are chainable.
  The scheduler detects cycles, missing systems and duplicates before execution.
- During `run`, access data through the declared queries. Wait for completion before using `world.get`,
  changing the structure of the world directly or starting another pass on that world.
  Workers receive copies of columns, with entity IDs valid only for the current call. Return values are ignored.
- After validation, the system publishes its changes before dependent systems start.
  On failure the scheduler stops launching tasks. `run` waits for active tasks and rejects the Promise.
  Changes from successful systems persist.

## Architecture and building from source

The web world shares entities and sparse Blood pools with the native engine.
Dynamic TS schemas use separate pools and do not register Blood types with matching names.
WASM selects entities. The adapter transfers dynamic component data in batches
and accesses native pools through short-lived memory views.
The [bridge](bridge/) exposes Blood array addresses only in web module builds.
Use queries for bulk access to avoid calling `get` on each row.

Building requires Node.js, npm, Blood 0.0.28, Clang with a wasm32 target and wasm-ld.
Set `WASM_CC` and `BLOOD_WASM_LD` to override the tool paths. From `web/` run the following commands.

```sh
npm ci
npm test
node examples/health.ts
node examples/resources.ts
node examples/app.ts
node examples/changes.ts
node examples/transform.ts
node examples/schedule.js
npm pack
```

`npm test` builds WASM and ES modules, checks types and runs tests with the real engine in Node.js.
Use `npm run build` to build without running the tests.
