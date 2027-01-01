import { App, Mut, Query, Startup, Update, component, i32, system, type Plugin } from "hemoglobin-engine"

const Position = component({ x: i32 })
const Velocity = component({ dx: i32 })

const launch = system(Query(Mut(Velocity)), rows => {
    for (const [v] of rows) v.dx++
})
const move = system(Query(Mut(Position), Velocity), rows => {
    for (const [p, v] of rows) p.x += v.dx
})

function MotionPlugin(): Plugin {
    return {
        name: "motion",
        build(app) {
            app.addSystem(Update, move)
        },
    }
}

function Game(speed: number): Plugin {
    return {
        name: "game",
        build(app) {
            app.add(MotionPlugin())
            app.world.spawn(Position({ x: 0 }), Velocity({ dx: speed }))
            app.addSystem(Startup, launch)
        },
    }
}

const app = await App.new()
try {
    app.add(Game(2))
    await app.run()
    await app.update()
    app.world.runSystem(system(Query(Position), rows => {
        for (const [p] of rows) console.log(p.x) // 6
    }))
} finally {
    app.close()
}
