import { Changed, Query, Schedule, createWorld, system } from "../dist/index.js"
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
