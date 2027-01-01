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
