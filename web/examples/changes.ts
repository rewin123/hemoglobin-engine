import { Added, Changed, Entity, Query, Removed, component, createWorld, i32, system } from "hemoglobin-engine"

const Health = component({ hp: i32 })
const watch = system({
    added: Query(Entity, Added(Health)),
    changed: Query(Health, Changed(Health)),
    removed: Query(Entity, Removed(Health)),
}, ({ added, changed, removed }) => ({
    added: [...added].length,
    hp: [...changed].map(([health]) => health.hp),
    removed: [...removed].length,
}))

const world = await createWorld()
try {
    world.spawn(Health({ hp: 100 }))
    world.clearTrackers()
    const hero = world.spawn(Health({ hp: 80 }))
    console.log(world.runSystem(watch)) // { added: 1, hp: [80], removed: 0 }
    world.insert(hero, Health({ hp: 85 }))
    console.log(world.runSystem(watch)) // { added: 0, hp: [85], removed: 0 }
    console.log(world.runSystem(watch)) // { added: 0, hp: [], removed: 0 }
    world.remove(hero, Health)
    console.log(world.runSystem(watch)) // { added: 0, hp: [], removed: 1 }
} finally {
    world.close()
}
