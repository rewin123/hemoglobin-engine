import {
    App, Commands, Mut, Query, Res, ResMut, Startup, Update, bundle, component, f32, plugin, resource, system, u32,
} from "hemoglobin-engine"

const Race = resource({ distance: f32(0), laps: u32(0) })
const Speed = resource({ value: f32 })
const Position = component({ x: f32(0) })
const car = bundle(() => [Position()])

const setupScene = system({ commands: Commands }, ({ commands }) => {
    commands.spawn(car())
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

export const FlightPlugin = plugin(app => {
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
