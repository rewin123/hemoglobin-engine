import { DeltaTime, LinearRotation, LinearVelocity, linearMotion, type Quat } from "hemoglobin-engine"
import { Commands, plugin, resource, Res, ResMut, u32, f32 } from "hemoglobin-engine"
import { App, Startup, Update, type Plugin } from "hemoglobin-engine"
import { Schedule, bool, component, entity, f64, i32, i64, mut, query, system, type Entity, type World } from "hemoglobin-engine"
import { Render, Transform, setRenderBackend } from "hemoglobin-engine"
import { THREE, ThreeRenderPlugin, ThreeSync, getThreeSystems, getThree } from "hemoglobin-engine/three"
import { OrbitControls } from "three/addons/controls/OrbitControls.js"

const Health = component({ hp: i32 })
const Speed = component({ dx: f64, dy: f64, active: bool })
const Counter = component({ id: i64 })
declare const world: World

const tick = system(
    query(mut(Health), Speed, entity),
    query(Counter).with(Health),
    query(entity).without(Speed),
    (heroes, counters, idle) => {
        for (const [health, speed, e] of heroes) {
            const id: Entity = e
            if (speed.active && world.alive(id)) health.hp += speed.dx
            // @ts-expect-error components are read-only by default
            speed.dy++
            // @ts-expect-error unknown component field
            health.typo = 1
        }
        for (const [counter] of counters) {
            const id: bigint = counter.id
            // @ts-expect-error i64 is bigint
            const invalid: number = counter.id
        }
        for (const [id] of idle) world.get(id, Speed)
        return 42
    },
)
const result: number = world.runSystem(tick)
// @ts-expect-error the callback's return type is preserved
const bad: string = world.runSystem(tick)
// @ts-expect-error all fields are required
Speed({ active: false, dx: 1 })
// @ts-expect-error no unknown fields in component literals
Health({ hp: 1, extra: 2 })
// @ts-expect-error i64 requires a bigint
Counter({ id: 1 })
// @ts-expect-error arbitrary objects are not components
world.spawn({ hp: 1 })
const e = world.spawn(Health({ hp: 2 }))
const hp: number | undefined = world.get(e, Health)?.hp
// @ts-expect-error a slot index alone is not an entity
world.despawn({ index: e.index })
// @ts-expect-error systems must finish synchronously
world.runSystem(system(async () => 1))
// @ts-expect-error snapshots are read-only
world.get(e, Health)!.hp++

const worker = tick.inWorker(import.meta.url, "tick")
const next = system(query(mut(Health)), async rows => {
    for (const [h] of rows) h.hp++
})
const schedule = new Schedule().add(worker.before(next)).add(next.after(worker))
const running: Promise<void> = schedule.run(world)
// @ts-expect-error a dependency must be another system
tick.after(Health)
// @ts-expect-error the schedule only accepts systems
schedule.add(query(Health))

world.clearTrackers()
world.runSystem(system(
    query(entity).added(Health).changed(Health, Speed),
    query(Speed).removed(Health),
    query(mut(Health)).changed(Health),
    (added, lost, updates) => {
        for (const row of added) {
            const id: Entity = row[0]
            // @ts-expect-error a marker never adds a component column
            row[1].hp++
        }
        for (const [speed] of lost) {
            // @ts-expect-error filters do not grant mutable access
            speed.dx++
        }
        for (const [h] of updates) h.hp++
    },
))
// @ts-expect-error change filters accept component types only
query(entity).removed(mut(Health))

const app = await App.new()
const basicPlugin: Plugin = { build(app) { app.addSystem(Startup, tick) } }
app.add(basicPlugin).add({ build(app) { app.addSystem(Update, worker.after(next)).addSystem(Update, next) } })
const active: boolean = app.hasPlugin(basicPlugin)
const frame: Promise<void> = app.update()
// @ts-expect-error a plugin must implement build
app.add(tick)
// @ts-expect-error no asynchronous registration
app.add({ async build() {} })
// @ts-expect-error unknown stage
app.addSystem("Updat", tick)
// @ts-expect-error addSystem requires a system
app.addSystem(Update, query(Health))


app.add(ThreeRenderPlugin({ systems: { cameras:false, resize: system(() => {}) } }))
const native = getThree(app)
const controls = new OrbitControls(native.camera, native.renderer.domElement)
native.onDispose(() => controls.dispose())
const player = app.world.spawn(Transform({ x:1 }), ThreeSync({ rotation:false }))
const group: THREE.Group = native.attach(player, new THREE.Group())
app.addSystem(Render, system(() => { group.rotation.y += 0.1 }).after(getThreeSystems(app).transforms))
native.draw = ({renderer, scene, camera}) => renderer.render(scene, camera)
setRenderBackend(app, { render(frame) {
    const x: number | undefined = frame.transforms.get(player)?.x
    // @ts-expect-error a snapshot is read only
    frame.transforms.get(player)!.x++
} })
// @ts-expect-error use a native Object3D
native.attach(player, {})
// @ts-expect-error transform fields are numbers
Transform({ y: false })

const Score = resource({ points: u32(0), distance: f32(0) })
const Config = resource({ age: u32, enabled: bool(true) })
const scorePlugin = plugin(app => {
    app.addResource(Score())
    app.addSystem(Startup, system(Commands, commands => commands.spawn(Health({ hp: 100 }))))
    app.addSystem(Update, system({
        score: ResMut(Score), config: Res(Config), heroes: query(Health),
    }, ({ score, config, heroes }) => {
        for (const [hero] of heroes) if (config.enabled) score.points += hero.hp
        // @ts-expect-error immutable resource
        config.age++
        // @ts-expect-error no unknown fields
        score.health++
    }))
})
app.add(scorePlugin)
const configPlugin = plugin((app, age: number) => { app.addResource(Config({ age })) })
app.add(configPlugin(3))
// @ts-expect-error argument required
configPlugin()
// @ts-expect-error no asynchronous registration
plugin(async app => { app.addResource(Score()) })
// @ts-expect-error missing field without default
Config()
// @ts-expect-error invalid scalar default
u32("0")
// @ts-expect-error not a query component
query(Score)
// @ts-expect-error cannot spawn a resource
world.spawn(Score())
// @ts-expect-error wrong access kind
Res(Health)
// @ts-expect-error cannot register a component as a resource
app.addResource(Health({ hp: 3 }))
const points: number | undefined = world.getResource(Score)?.points
// @ts-expect-error immutable snapshot
world.getResource(Score)!.points++

const actor = world.spawn(Transform({ translation: { x: 1 }, scale: { y: 2 } }), LinearVelocity({ z: -3 }), LinearRotation())
world.insertResource(DeltaTime({ seconds: 1/60 }))
world.runSystem(linearMotion)
const quaternion: Readonly<Quat> = world.get(actor, Transform)!.rotation
// @ts-expect-error the read-only row also protects nested vectors
world.get(actor, Transform)!.translation.x++
system(query(mut(Transform), LinearRotation), rows => {
    for (const [pose, spin] of rows) {
        pose.rotation = quaternion
        pose.scale.z = 1
        pose.translation.x += spin.y
        // @ts-expect-error velocity is read-only
        spin.x++
    }
})
// @ts-expect-error malformed quaternion
Transform({ rotation: { x: 0, y: 0, z: 0 } })
