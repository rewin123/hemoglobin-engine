# Hemoglobin Engine (Hb)

Hemoglobin is an experimental entity component system (ECS) engine written in [Blood](https://github.com/anomalyco/blood).
A single `World` holds many component types. Define new types in your game without editing a central list or deriving `World`.

## Blood in the browser

[Open the demo and run Benchmark](https://hemoglobin-engine.aloftlens128.chatgpt.site/)

The [four interactive scenes](web/examples/showcase/) let you edit the flight system of 100,000 birds,
mine blocks in first person, drop a meteor on a city of 10,000 residents and load mods into a space station's atmosphere simulation.
The Benchmark button compares position updates in Blood, JavaScript, bitECS and Bevy ECS in the same browser.
See the [methodology and results](benchmarks/showcase/README.md) and [scene designs](docs/showcase/README.md).

From `web`, run `npm ci`, `npm run build` and `python3 -m http.server 8080`.
Open `http://localhost:8080/examples/showcase/`. You can also serve the [prebuilt files](web/README.md#blood-editor-in-the-browser)
over HTTP or from a CDN. The [browser compiler](web/compiler/README.md) supports numeric systems with multiple queries, arithmetic
and SIMD. This subset of Blood excludes user-defined derives and unrestricted access to the standard library.

[ChildOf, Parent and Children](docs/showcase/hierarchy.md) work with `HierarchyPlugin` to compute world-space affine transforms for rendering.
Run `blood run hb.hierarchy_example.main`. [SIMD vectors](docs/vectors.md) with two, three or four `f32` or `i32` coordinates are available in Blood and [TypeScript](docs/vectors-ts.md).

## 3D and Three.js

In [Penguin Drift](web/examples/penguin-drift/index.html), guide a flock down an icy track to the ocean.
Collect up to 576 penguins, jump off ramps and smash through snow walls. Each follower is an ECS entity.
Three.js draws the flock with `InstancedMesh`. The [game systems](web/examples/penguin-drift/game.js) can also run without graphics.

In [Solar Flight](web/examples/solar/index.html), steer a ship past barriers and collect rings.
ECS systems handle the camera, lighting, positions and visibility. The game sets the ship's bank angle
directly on a `THREE.Object3D`. Both games require the built web package and a browser with WebGL 2.

```sh
cd web
npm ci
npm run build
python3 -m http.server 3000 --bind 127.0.0.1
```

- [Penguin Drift](http://127.0.0.1:3000/examples/penguin-drift/) — steer with the arrow keys, A/D or touch.
  Press Space or tap the jump button to jump. Press Esc to pause.
- [Solar Flight](http://127.0.0.1:3000/examples/solar/) — press Space to start. Steer with the arrow keys or A/D.
  On a phone, drag a finger across the screen.

Add `ThreeRenderPlugin` to enable [web rendering](web/README.md#threejs-and-ecs).
You retain direct access to Three.js and can disable, replace or extend each built-in system.
The core module runs without Three.js. Call `setRenderBackend` between frames to switch backends.
Native Blood currently has no graphics backend.

## Native 3D components

[Transform](src/systems/transform.blood) stores local position, quaternion rotation and scale.
It defaults to the origin, identity rotation and unit scale. `LinearVelocity` specifies displacement per second along the parent axes.
`LinearRotation` specifies local angular velocity in radians per second. You can use either velocity component independently.

```blood
let world = hb.World.new()
defer hb.World.close(move world)
world.insert_resource(hb.DeltaTime { seconds: 0.5 })
let ship = world.spawn((
    hb.Transform.from_xyz(0.0, 1.0, 0.0),
    hb.LinearVelocity { z: -8.0 },
    hb.LinearRotation { y: 1.0 },
))
world.run_system(hb.linear_motion.system)
```

With `App`, register `app.add_system(.Update, hb.linear_motion.scheduled())` and update `DeltaTime` before each frame.
You must explicitly run or schedule the system. The same operations are [available in TypeScript](web/README.md#native-blood-components).
When JS calls `linearMotion`, only the time step crosses into WASM. Positions, velocities and quaternions stay in Blood pools.

Run `blood run hb.transform_example.main` or, after building the web package, `node web/examples/transform.ts`.
The [movement benchmark](benchmarks/README.md#movement-in-webassembly) compares three ways to update the same scene.

## TypeScript and JavaScript

The [web package](web/README.md) lets you define components and systems directly in TS or JS.
Adding a schema requires no WebAssembly rebuild. The world keeps components between calls.
For dynamic schemas the adapter transfers data in batches.

Query names become fields of the system argument. TypeScript infers column types from `Query`.
Request a component type to read it or `Mut(T)` to write it.
`With`, `Without`, `Added`, `Changed` and `Removed` only select rows. No decorators or custom bundler are required.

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

For a single query, use the shorthand `system(Query(Mut(Position), Velocity), movers => { … })`.
Both forms work with `world.runSystem` and `Schedule`. See the [change tracking example](web/examples/changes.ts).

Building from source requires Node.js, Blood 0.0.28, Clang with wasm32 support and wasm-ld.
The TypeScript example runs on Node.js 24.

```sh
cd web
npm ci
npm test
node examples/health.ts
node examples/resources.ts  # distance resource and plugin options
node examples/app.ts        # two plugins and two frames, x = 6
node examples/changes.ts    # add, replace and remove a component
node examples/schedule.js   # two systems in workers, then print 85 15
```

In the [Canvas example](web/examples/index.html), one system updates satellite positions and another draws them.
See the [browser instructions](web/README.md).

## Quick start

With Blood 0.0.28 installed, run one of the [examples](examples/) from the project root.

```sh
blood run                  # the ship picks up the beacon on tick five
blood run hb.example.main  # the hero's health rises from 80 to 85
blood run hb.resources_example.main # shared distance counter, distance = 6
blood run hb.app_example.main       # two plugins and two frames, x = 6
blood run hb.commands_example.main  # launch and despawn the ship, x = 5
blood run hb.schedule_example.main  # two chains of systems, x = 3, hp = 24
blood run hb.changes_example.main   # track Health changes
```

The [second example](examples/components.blood) defines `Health`, `Regen` and `Frozen` with `@derive(hb.Component)`.
Healing skips frozen heroes.

## App and plugins

`App` owns the world, a plugin registry and a schedule for each stage. `app.add` calls `build` immediately.
The plugin gets mutable access to the app and can spawn entities, add other plugins and register systems.

```blood
@derive(hb.System)
priv fn setup_scene(mut commands: hb.Commands) {
    commands.spawn((hb.Position { x: 0, y: 0 }, hb.Velocity { dx: 2, dy: 0 }))
}

@derive(Copy)
struct MotionPlugin {}

impl hb.Plugin for MotionPlugin {
    fn build(plugin: MotionPlugin, mut app: hb.App) {
        app.add_system(.Startup, setup_scene.scheduled())
        app.add_system(.Update, hb.movement.scheduled())
    }
}

pub fn main() fails { hb.ScheduleError } {
    let app = hb.App.new()
    defer hb.App.close(move app)
    app.add(MotionPlugin {})
    app.run()?
}
```

In the [Blood example](examples/app.blood) and the [TypeScript version](web/examples/app.ts),
the game plugin adds motion. Startup raises the speed from 2 to 3. The position reaches 3 after one frame and 6 after two.

| When | Stage order |
|---|---|
| Once before the first frame | `PreStartup` → `Startup` → `PostStartup` |
| Every frame, including the first | `First` → `PreUpdate` → `Update` → `PostUpdate` → `Last` |

- `run()` executes one frame by default. For a game loop, call `update()` each frame. You can modify `app.world` between frames.
- Register systems and plugins before starting. In Blood, the first instance of each plugin type sets its options.
  Later calls to `add` skip that type, including nested registrations. Check with `app.has_plugin<MotionPlugin>()`.
- Within a stage, link systems from different plugins using `before` and `after`.
  The engine validates all stages before running any system. The table determines order across stages.
- In Blood, systems registered by plugins run sequentially on the world's owner thread.
  Blood 0.0.28 prevents passing stored function pointers to workers. To run systems in parallel,
  use a [typed schedule](#parallel-scheduling) with `schedule.run(mut app.world)?`.
  In the [web package](web/README.md#app-and-plugins), each stage uses a `Schedule` that supports workers.

[Bevy's App](https://github.com/bevyengine/bevy/blob/main/crates/bevy_app/src/app.rs) holds a collection of
[SubApps](https://github.com/bevyengine/bevy/blob/main/crates/bevy_app/src/sub_app.rs), a runner and a fallback error handler.
Each `SubApp` has its own world, plugin registry and selected schedule. Hemoglobin currently has one world, one runner
and a [Plugin.build](https://github.com/bevyengine/bevy/blob/main/crates/bevy_app/src/plugin.rs) method.
It uses the startup and frame stages from [Bevy's main schedule](https://github.com/bevyengine/bevy/blob/main/crates/bevy_app/src/main_schedule.rs),
omitting fixed time steps and scene loading.

## Resources

A resource stores a single value of its type per world. In the [flight game](web/examples/solar/game.js),
`Race` holds distance, speed and points. Register the plugin with `app.add(FlightPlugin)`.
`Startup` systems use `Commands` to spawn entities. `Update` systems handle input, motion, collisions and the camera.

```ts
const Race = resource({ distance: f32(0) })
const drive = system({ race: ResMut(Race) }, ({ race }) => {
    race.distance += 3
})

const FlightPlugin = plugin(app => {
    app.addResource(Race())
    app.addSystem(Update, drive)
})
```

The [web package](web/README.md#resources-and-commands) provides `Res` for reads and `ResMut` for writes,
including in worker systems. In Blood, any `std.Storable` type can be a resource without an extra derive.

```blood
@derive(Copy)
struct Race { distance: i64 = 0 }

@derive(hb.System)
priv fn drive(race: hb.ResMut<Race>) {
    let _ = race.update { mut run => run.distance += 3 }
}
```

- Call `app.add_resource(Race {})` during setup. Once the world is running, use
  `insert_resource`, `has_resource<T>()`, `get_resource<T>()` and `remove_resource<T>()`.
- For `T: std.Clone`, `Res<T>` and `ResMut<T>` expose a snapshot via `get()`, which returns `Option<T>`.
  `ResMut.update` returns `false` if the resource is missing or already borrowed.
- A typed `Schedule` allows concurrent reads. A write excludes other access to that resource.
  Resources and components of the same type are independent. The owner thread handles `std.Pinned` data.

See the [Blood example](examples/resources.blood) and [TypeScript example](web/examples/resources.ts).

## Deferred commands in Blood

Place `mut commands: hb.Commands` anywhere in the argument list of a function marked with `@derive(hb.System)`.
You can queue structural changes inside `each`. Here ships gain velocity and leave the dock at startup.

```blood
@derive(Copy, hb.Component)
struct Docked {}

@derive(hb.System)
priv fn launch(
    ships: hb.SystemQuery<hb.Entity, hb.With<Docked>>,
    mut commands: hb.Commands
) {
    ships.each { ship =>
        commands.remove<Docked>(ship)
        commands.insert(ship, hb.Velocity { dx: 5, dy: 0 })
    }
}
```

Call `world.run_commands(launch.system)` once to get the system's return value.
Use `launch.scheduled()` in an `App` or `Schedule`. If a `setup` system spawns the ships in the same stage,
use `launch.scheduled().after(setup.scheduled())`.

The engine applies commands from a single queue in call order after the system returns and before its dependents run.
A second query inside `launch` still sees the ships in the dock.
After the system returns, `Removed<Docked>` and `Added<hb.Velocity>` match them.

| Call | Effect after the system returns |
|---|---|
| `commands.spawn(bundle)` | Spawn an entity with one or more components |
| `commands.insert(e, bundle)` | Add or replace components on the entity |
| `commands.remove<T>(e)` | Remove the component of type `T` |
| `commands.despawn(e)` | Remove the entity and all its components |
| `commands.insert_resource(value)` | Set the resource for the value's type |
| `commands.remove_resource<T>()` | Remove the resource of type `T` |
| `commands.queue(action)` | Run a game command that implements `hb.Command` |

`spawn` returns `()`. The ID becomes available when the queue drains.
A subsequent system can retrieve it via `SystemQuery<hb.Entity, ...>`.
Built-in commands targeting despawned entities are skipped even if another entity has reused the slot.
Queued values must satisfy `std.Storable`. To define a command, implement `fn apply(move command: MyCommand, mut w: hb.World)`.

See the [runnable example](examples/commands.blood), [queue implementation](src/ecs/commands.blood)
and the TypeScript [Commands parameter](web/README.md#resources-and-commands).

## Systems

Pass a function to `world.run_system`. The engine uses its parameter type to prepare queries against the current world.
This system reads `Regen` and updates `Health`.

```blood
priv fn heal(heroes: hb.SystemQuery<(hb.Mut<Health>, Regen), hb.Without<Frozen>>) {
    heroes.each { mut health, regen => health.hp += regen.amount }
}

priv fn demo() -> Option<Health> {
    let world = hb.World.new()
    defer hb.World.close(move world)

    let hero = world.spawn((Health { hp: 80 }, Regen { amount: 5 }))
    let _ = world.spawn((Health { hp: 25 }, Regen { amount: 2 }, Frozen {}))

    world.run_system(heal)
    world.get<Health>(hero) // .Some(Health { hp: 85 })
}
```

Each call invokes the function once, even in an empty world. The system calls `each` to visit entities.
Run the built-in movement system with `world.run_system(hb.movement)` or `world.tick()`.

### Multiple queries in one system

Mark the function with `@derive(hb.System)` and declare queries directly in the argument list.
The engine imposes no limit on their number. In the [heroes example](examples/components.blood),
the system heals heroes and then counts total health and frozen entities.

```blood
@derive(hb.System)
priv fn update_heroes(
    healing: hb.SystemQuery<(hb.Mut<Health>, Regen), hb.Without<Frozen>>,
    visible: hb.SystemQuery<Health, hb.Or<hb.With<hb.Position>, hb.With<Frozen>>>,
    frozen: hb.SystemQuery<hb.Entity, hb.With<Frozen>>
) -> (i64, u64) {
    healing.each { mut health, regen => health.hp += regen.amount }
    let total: i64 = 0
    visible.each { health => total += health.hp }
    let count: u64 = 0
    frozen.each { _ => count += 1 }
    (total, count)
}
```

Blood keeps the original function and generates [`update_heroes.system`](src/ecs/derive_system.blood) at compile time.
Pass the generated function to the world.

```blood
let (total, frozen) = world.run_system(update_heroes.system)
```

Queries, resources and groups of parameters implement `hb.SystemParam`. Declare them without `mut` or `move`.
Use `hb.Mut<T>` in the query to request write access. You can also pass a single
[`mut commands: hb.Commands`](#deferred-commands-in-blood). Functions can take no arguments and can return a value.
Systems with `needs` or `fails` are currently unsupported. Each `each` call releases its pools on return,
so a second query sees the updated health. Queries remain valid only for the duration of the system call.

### Reusing queries

If several systems use the same queries, group them in a struct with `@derive(hb.SystemParam, Copy)`.
Pairs and triples of `Copy` parameters also work. You can nest structs and tuples.
Pass a function with one such argument directly to `world.run_system` without `@derive(hb.System)`.
See the [system tests](src/ecs/system_tests.blood).

If you previously implemented `SystemParam<R>.run` by hand, implement
[`SystemParam.bind(context)`](src/ecs/system.blood) instead. It returns the parameter, and the world calls the function.
For a generic struct such as `Stats<T>` containing a `SystemQuery<T>`, write the `impl` by hand.
Blood 0.0.28 would otherwise derive a requirement that the component `T` itself implement `SystemParam`.

Outside a system, pass the world explicitly to `each`.

```blood
let frozen: Vec<hb.Entity> = []
hb.Query<hb.Entity, hb.With<Frozen>> {}.each(world) { e => frozen.push(e) }
```

## Parallel scheduling

`@derive(hb.System)` also makes the function available through `.scheduled()`.
In the [schedule example](examples/schedule.blood), healing and movement are independent.
Doubling health waits for healing. Stopping waits for movement.

```blood
let walk = hb.movement.scheduled()
let regen = heal.scheduled()
let schedule = hb.Schedule.new()
    .add(double_health.scheduled().after(regen))
    .add(walk.before(stop.scheduled()))
    .add(regen)
    .add(stop.scheduled())

provide { std.tasks.PoolTasks } {
    schedule.run(mut world)?
}
```

In Blood, each `add` returns a new schedule whose type includes the added task.
This lets the scheduler send tasks to workers without passing function pointers.
Enable `PoolTasks` in `main` or in the test. Declare `needs { std.tasks.Tasks } fails { hb.ScheduleError }`
on functions that run the schedule. Use `BLOOD_THREADS=1` to check the result on a single thread.
In [TypeScript](web/README.md#schedule), call `new Schedule()`, add each system with `schedule.add(...)`
and use `await schedule.run(world)`.

- Each system runs once per pass. You can reuse the schedule across frames and worlds. The scheduler discards return values.
- `after` and `before` declare dependencies. Add each system once, in any order.
  Duplicate systems, missing dependencies and cycles stop the run before the first system executes.
- Reads can overlap. A write prevents other systems from reading or writing the same type in any query.
  `With` and `Without` check membership without reading values. Different filters do not permit simultaneous writes to the same type.
- As in [Bevy's executor](https://github.com/bevyengine/bevy/blob/main/crates/bevy_ecs/src/schedule/executor/multi_threaded.rs),
  only explicit dependencies guarantee order. After each completion the scheduler checks which systems are ready.
  It favors systems that block fewer other ready systems. Registration order gives no guarantee.
- A system with `Commands` runs exclusively on the world's owner thread. Before resuming parallel execution,
  the scheduler accounts for any new component and resource types. The world's structure stays fixed while workers are active.
- Native workers access the declared pools. Since iteration borrows a whole pool, the scheduler creates copies
  for concurrent readers of a type. Writes require `std.Portable` and reads additionally require `std.Clone`.
  Systems with `std.Pinned` data, custom parameters or unknown filters run separately on the owner thread.

If you implement `SystemTask.execute` and `Dispatch.invoke` manually, add `mut commands: hb.Commands` as the final argument.
Include `hb.exclusive_access()` in the access declaration for systems that queue commands.
`@derive(hb.System)` handles both automatically.

## Queries

In `Query<D, F>` and `SystemQuery<D, F>`, the first parameter determines what the callback receives.
The optional second parameter filters entities. Inside `namespace hb`, omit the `hb.` prefix.

| Query | What the callback receives |
|---|---|
| `Query<Entity>` | The ID of every live entity, including empty entities |
| `Query<Entity, With<A>>` | IDs of entities with `A` |
| `Query<Entity, Added<A>>` | IDs of entities that gained `A` |
| `Query<Entity, Removed<A>>` | IDs of live entities that lost `A` |
| `Query<B, Changed<A>>` | Only `B` for entities whose `A` changed |
| `Query<A, Changed<A>>` | Read access to changed values of `A` |
| `Query<A>` | A shared reference to `A` |
| `Query<Mut<A>>` | A mutable reference to `A`. Call `each(mut world)` |
| `Query<(A, Mut<B>), Without<C>>` | Read access to `A` and write access to `B` on entities without `C` |
| `Query<A, (With<B>, Without<C>)>` | `A` when `B` is present and `C` is absent |
| `Query<A, Or<With<B>, With<C>>>` | `A` if either `B` or `C` is present. A row matching both is visited once |

Filters implement the [QueryRequst trait](src/ecs/query/filter.blood). You can nest conditions.
Each call to `each` looks up pools in the supplied world. `With` and `Without` check membership bits without reading component values.

Request a single component or a pair of distinct types. Each member of a pair has its own `Mut` mode.
A pair with two identical types yields no rows. While a callback holds a component reference,
a nested query can test membership but cannot borrow another value from that pool.

### Change tracking

Use `Added<T>`, `Removed<T>` and `Changed<T>` as the second parameter of `Query` or `SystemQuery`,
including in condition pairs and `Or`. Filters only select rows. Request `T` for read access or `Mut<T>` for write access.

```blood
@derive(hb.System)
priv fn watch(
    joined: hb.SystemQuery<hb.Entity, hb.Added<Health>>,
    updates: hb.SystemQuery<Health, hb.Changed<Health>>,
    lost: hb.SystemQuery<hb.Entity, hb.Removed<Health>>
) -> (u64, i64, u64) {
    let count: u64 = 0
    joined.each { _ => count += 1 }
    let hp: i64 = 0
    updates.each { h => hp += h.hp }
    let removed: u64 = 0
    lost.each { _ => removed += 1 }
    (count, hp, removed)
}
```

Each `@derive(hb.System)` function has a separate last-run marker per world.
`world.run_system(watch.system)` and `watch.scheduled()` share that marker.
The first call sees changes since world creation or the last `world.clear_trackers()`.
For direct `Query.each` calls, closures and functions without the `.system` wrapper,
only `world.clear_trackers()` sets the baseline. That call also advances the baseline for all systems in the world.

- Adding a component through `spawn` or `insert` sets both `Added` and `Changed`. Replacing it with `insert` sets only `Changed`.
- Yielding a row with `Mut<T>` marks `T` as changed even without assignment. No value comparison is needed.
  Reads and skipped rows leave the marker unchanged.
- Inside a named system, the set of rows matching change filters stays stable throughout the call.
  The next system sees published changes. In a `Schedule`, `Changed<T>` synchronizes with writes to `T`.
  Use `.after(writer)` to guarantee observation after a specific write.
- After `remove`, only `Removed` matches. Reinsertion clears the removal marker.
  Each row appears once per iteration. A new entity reusing a slot after `despawn` does not inherit the old markers.

The [Blood example](examples/changes.blood) and [TypeScript example](web/examples/changes.ts) show the same component lifecycle.

## Project layout

| Location | Contents |
|---|---|
| [src/app](src/app/) | Application, plugins and stage order |
| [src/ecs](src/ecs/) | [World](src/ecs/world.blood), [Entity](src/ecs/entity.blood), [Component](src/ecs/component.blood) and [Bundle](src/ecs/bundle.blood) |
| [src/ecs/resource.blood](src/ecs/resource.blood) | World resources and the `Res` and `ResMut` parameters |
| [src/ecs/system.blood](src/ecs/system.blood) | System execution, [@derive(System)](src/ecs/derive_system.blood), parameters and [SystemQuery](src/ecs/query/system_query.blood) |
| [src/ecs/schedule.blood](src/ecs/schedule.blood) | Scheduling, the [dependency graph](src/ecs/schedule_graph.blood) and [pool access](src/ecs/storage/schedule_access.blood) |
| [src/ecs/query](src/ecs/query/) | [Query and Mut](src/ecs/query/query.blood), [component pairs](src/ecs/query/pair.blood) and [filters](src/ecs/query/filter.blood) |
| [src/ecs/storage](src/ecs/storage/) | Type registry, dense arrays, sparse indices and a separate fixed group |
| [src/systems](src/systems/) | Built-in systems and their components, starting with [movement](src/systems/motion.blood) |
| [web/src/render.ts](web/src/render.ts) and [Three.js](web/src/three.ts) | Frame snapshots, rendering [systems](web/src/three-systems.ts) and [backend](web/src/three-backend.ts) |
| [web](web/) and [src/web](src/web/) | TS/JS package, examples and WASM operations on native and dynamic components |
| [examples](examples/) | Small runnable programs and game-specific components |
| [benchmarks](benchmarks/) | Engine measurements and a separate [storage lab](benchmarks/storage/README.md) |

Tests live next to their implementations in `*_tests.blood`. All folders share the `hb` API.
Follow the [development principles](PRINCIPLES.md) when contributing.

## How World works

- **Registration.** `@derive(hb.Component)` generates `Component` and `Bundle` implementations.
  Inside `namespace hb`, use `@derive(Component)`. Components must own their data. `Copy` is optional.
- **Creation.** `spawn_empty()` creates an empty entity. `spawn` accepts a component, a pair, a triple or nested tuples.
  Values apply from left to right. For repeated types the last value wins.
  `std.BitSet.MAX_BITS` limits the slot count to 2³⁰ in Blood 0.0.28.
- **Access.** `insert` adds or replaces a component. `get<T>` returns an owned copy in `Option<T>` and requires `std.Clone`.
  `remove<T>` returns the value itself. `despawn` removes all components and frees the slot.
  IDs are local to a world. A generation counter prevents access through stale IDs.
- **Iteration.** `world.each<A, B>` is shorthand for `Query<(Mut<A>, B)> {}.each(mut world)`.
  The first query on an available pair aligns shared rows at the start of both arrays.
  After structural changes, the next query rebuilds the group. Overlapping pairs use the sparse index.
  Iteration order can change.
- **Lifetime.** `World` is a linear type. Write `defer hb.World.close(move world)` immediately after creation.
  The engine uses checked [std.hot](https://github.com/anomalyco/blood/blob/v0.0.28/std/hot.blood)
  handles for pools and releases them on close. The world stays on its creating thread.
  Pool lookup is linear in the number of registered types and occurs outside the entity loop.

The web and native worlds share entity and pool code. The web world stores three native 3D components
in typed pools and dynamic schemas in separate columns. A general editor and a built-in renderer are planned.

## Using the engine from a separate package

For local development, put the engine and game in one Blood workspace.
Move `toolchain` from the engine manifest to the root `workspace.blood`.
In `engine/package.blood`, replace `entry: "hb.main"` with `src: "src"` to include only the library in the dependency.
The game's entry point must enable `PoolTasks`. Blood prevents examples inside dependencies from doing so.
These files assume directories named `engine` and `game`.

```blood
// workspace.blood
Workspace { members: ["engine", "game"], toolchain: "0.0.28" }
```

```blood
// game/package.blood
Package { name: "game", entry: "game.main", deps: [Dep { name: "hb" }] }
```

Use `namespace game` in your game code and run `blood run game.main`.
The bundled examples work without a workspace.

## Verification

```sh
blood check
blood test --engine native
blood lint
blood build
```

See [benchmark commands and limitations](benchmarks/README.md).

## License

Hemoglobin Engine is distributed under the [MIT License](LICENSE).
Bundled third-party software retains its own licenses.
