import {
    Added, Changed, Entity, Mut, Query, Removed, Schedule, With, Without,
    component, i32, f64, bool, query, system, type Rows, type World,
} from "hemoglobin-engine"

declare const world: World
const Health = component({ hp: i32 })
const Frozen = component({})
const Position = component({ x: f64, y: f64 })
const Velocity = component({ dx: f64, dy: f64, active: bool })

const update = system({
    added: Query(Entity, Added(Health)),
    removed: Query(Entity, Removed(Health)),
    changed: Query(Mut(Health), Changed(Health)),
    mixed: Query(With(Health), Entity, Position, Without(Frozen), Mut(Velocity), Changed(Position)),
    onlyFilter: Query(Added(Velocity)),
}, ({ changed, removed, added, mixed, onlyFilter }) => {
    for (const [health] of changed) {
        health.hp += 10
        // @ts-expect-error wrong field type
        health.hp = false
    }
    for (const row of added) {
        const e: Entity = row[0]
        const one: 1 = row.length
        // @ts-expect-error Added is a filter, not a component column
        row[1].hp++
    }
    for (const [e] of removed) {
        world.alive(e)
        // @ts-expect-error only entity identity was requested
        e.hp++
    }
    for (const [e, pos, vel] of mixed) {
        world.alive(e)
        vel.active = pos.x > vel.dx
        // @ts-expect-error components are read-only unless marked Mut
        pos.x += 1
        // @ts-expect-error column order matches the data terms
        vel.x++
    }
    for (const row of onlyFilter) {
        const zero: 0 = row.length
    }
    return 42
})
const total: number = world.runSystem(update)
// @ts-expect-error callback return type is preserved
const bad: string = world.runSystem(update)

const movement = system(Query(Mut(Position), Velocity), movers => {
    for (const [p, v] of movers) {
        p.x += v.dx
        // @ts-expect-error read-only column in a positional query
        v.dy++
    }
})
const select = Query(Entity, Health, Without(Frozen))
const compatible: Query = select
const render = system({ visible: select, legacy: query(Health) }, groups => {
    const rows: Rows<typeof select> = groups.visible
    for (const [e, h] of rows) {
        world.alive(e)
        // @ts-expect-error h is a read snapshot
        h.hp++
    }
    // @ts-expect-error only declared names exist
    groups.hidden
})
const asyncJob = system({ targets: select }, async ({ targets }) => [...targets].length)
const done: Promise<void> = new Schedule().add(movement).add(update.after(movement)).add(render).add(asyncJob).run(world)
// @ts-expect-error async named systems require Schedule
world.runSystem(asyncJob)
// @ts-expect-error values must be queries
system({ invalid: Health }, () => {})
// @ts-expect-error filters require a component type
Query(Entity, Changed(Mut(Health)))
// @ts-expect-error Mut may not wrap a filter
Query(Mut(Added(Health)))

// A game can export reusable filters and query declarations in its own .d.ts.
export const newlyAdded = Added(Health)
export const newHeroes = Query(Entity, newlyAdded)
