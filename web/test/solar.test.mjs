import { test } from "node:test"
import assert from "node:assert/strict"
import { App, Query, Transform, system } from "hemoglobin-engine"
import { FlightPlugin, Ship, Race } from "../examples/solar/game.js"

test("the flight simulation runs headlessly, collects rings, pauses, crashes and resets", async (t) => {
    const app = await App.new()
    t.after(() => app.close())
    const input = { dt: 0.05, narrow: 0, axis: 0 }
    const events = []
    app.add(FlightPlugin(input, (name) => events.push(name)))
    const read = system(Query(Ship, Transform), Query(Race), (pilots, races) => {
        const [[pilot, pos]] = pilots
        const [[race]] = races
        return { pilot, pos, race }
    })
    for (let i = 0; i < 10; i++) await app.update()
    const first = app.world.runSystem(read)
    assert.equal(first.race.rings, 1)
    assert.equal(first.race.points, 100)
    input.dt = 0
    await app.update()
    assert.deepEqual(app.world.runSystem(read), first)
    input.dt = 0.05
    for (let i = 0; i < 150; i++) await app.update()
    assert.equal(app.world.runSystem(read).pilot.shields, 0)
    assert.equal(events.at(-1), "end")
    input.reset = true
    input.dt = 0
    await app.update()
    const restart = app.world.runSystem(read)
    assert.equal(restart.race.points, 0)
    assert.equal(restart.pilot.shields, 3)
    input.dt = 0.05
    input.axis = -1
    for (let i = 0; i < 9; i++) await app.update()
    assert.equal(app.world.runSystem(read).pos.x, -4.5)
})
