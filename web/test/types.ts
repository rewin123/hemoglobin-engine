import { Schedule, bool, component, entity, f64, i32, i64, mut, query, system, type Entity, type World } from "hemoglobin-engine"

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
