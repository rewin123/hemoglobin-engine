// Both the browser and Node can import this module in a worker. Keep the
// application entry point (world creation, UI, schedule.run) in a separate file.
import { Entity, Mut, Query, Without, component, i32, system } from "../dist/index.js"

export const Health = component({ hp: i32 })
export const Energy = component({ amount: i32 })
export const Regen = component({ amount: i32 })
export const Frozen = component({})

export const heal = system({
    heroes: Query(Mut(Health), Regen, Without(Frozen)),
    all: Query(Health),
}, ({ heroes, all }) => {
    for (const [health, regen] of heroes) health.hp += regen.amount
    let total = 0
    for (const [health] of all) total += health.hp
    return total
}).inWorker(import.meta.url, "heal")

export const recharge = system(Query(Mut(Energy), Regen, Entity), heroes => {
    for (const [energy, regen] of heroes) energy.amount += regen.amount
}).inWorker(import.meta.url, "recharge")
