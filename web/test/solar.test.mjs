import { test } from "node:test"
import assert from "node:assert/strict"
import { App, Query, Res, Transform, system } from "hemoglobin-engine"
import { FlightPlugin, Ship, Race, Controls } from "../examples/solar/game.js"

test("the flight simulation runs headlessly, collects rings, pauses, crashes and resets", async (t) => {
    const app = await App.new()
    t.after(() => app.close())
    const input = { dt: 0.05, narrow: 0, axis: 0 }
    app.add(FlightPlugin)
    const tick = () => {
        app.world.insertResource(Controls(input))
        return app.update()
    }
    const read = system(Query(Ship, Transform), Res(Race), (pilots, race) => {
        const [[pilot, pos]] = pilots
        return { pilot, pos, race }
    })
    for (let i = 0; i < 10; i++) await tick()
    const first = app.world.runSystem(read)
    assert.equal(first.race.rings, 1)
    assert.equal(first.race.points, 100)
    input.dt = 0
    await tick()
    assert.deepEqual(app.world.runSystem(read), first)
    input.dt = 0.05
    for (let i = 0; i < 150; i++) await tick()
    assert.equal(app.world.runSystem(read).pilot.shields, 0)
    input.reset = true
    input.dt = 0
    await tick()
    const restart = app.world.runSystem(read)
    assert.equal(restart.race.points, 0)
    assert.equal(restart.pilot.shields, 3)
    input.dt = 0.05
    input.reset = false
    input.axis = -1
    for (let i = 0; i < 9; i++) await tick()
    assert.equal(app.world.runSystem(read).pos.x, -4.5)
})
