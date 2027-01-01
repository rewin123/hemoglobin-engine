import { test } from "node:test"
import assert from "node:assert/strict"
import { App, Query, system } from "hemoglobin-engine"
import {
    DriftPlugin,
    Run,
    Input,
    Gate,
    Friend,
    course,
    FINISH,
    capacity,
    LIMIT,
} from "../examples/penguin-drift/game.js"

async function game(t) {
    const app = await App.new()
    t.after(() => app.close())
    app.add(DriftPlugin)
    await app.update()
    const tick = async (fields) => {
        app.world.insertResource(Input(fields))
        await app.update()
        return app.world.getResource(Run)
    }
    const inspect = system(Query(Friend), Query(Gate), (birds, gates) => ({
        birds: Array.from(birds, ([b]) => ({ ...b })),
        gates: Array.from(gates, ([g]) => ({ ...g })),
    }))
    return { tick, inspect: () => app.world.runSystem(inspect) }
}

test("Penguin Drift recruits only once, freezes on pause and empties the flock on restart", async (t) => {
    const { tick, inspect } = await game(t)
    const start = inspect()
    assert.equal(start.gates.length, course.length)
    let run
    for (let i = 0; i < 10; i++) run = await tick({ dt: 0.1 })
    assert.equal(run.flock, 6)
    const collected = inspect()
    assert.equal(collected.birds.length, 5)
    assert.deepEqual(await tick({ dt: 0 }), run)
    assert.deepEqual(inspect(), collected)
    for (let i = 0; i < 14; i++) run = await tick({ dt: 0.05, axis: 1 })
    assert.equal(run.x, LIMIT)
    run = await tick({ reset: true })
    assert.deepEqual(run, Run().fields)
    assert.deepEqual(inspect(), start)
})

test("jumping clears a barrier, a crash removes the tail, and a solo leader survives", async (t) => {
    const { tick, inspect } = await game(t)
    async function approach(solo = false) {
        let run = await tick({ reset: true })
        for (let i = 0; i < 80 && run.distance < 109; i++)
            run = await tick({ dt: 0.1, drag: true, target: solo && run.distance < 94 ? -LIMIT : 0 })
        assert.ok(run.distance >= 109)
        assert.equal(run.flock, solo ? 1 : 6)
    }
    await approach()
    await tick({ dt: 0.1, jump: true })
    let run
    for (let i = 0; i < 4; i++) run = await tick({ dt: 0.1, jump: true })
    assert.equal(run.jumps, 1)
    assert.equal(run.flock, 6)
    assert.equal(run.stun, 0)
    await approach()
    for (let i = 0; i < 5; i++) run = await tick({ dt: 0.1 })
    assert.ok(run.stun > 0)
    assert.equal(run.flock, 4)
    assert.deepEqual(
        inspect()
            .birds.map((b) => b.id)
            .sort(),
        [0, 1, 2],
    )
    await approach(true)
    for (let i = 0; i < 5; i++) run = await tick({ dt: 0.1 })
    assert.equal(run.flock, 1)
})

test("the entire descent is navigable, including all automatic jumps, walls and the ocean landing", async (t) => {
    const { tick, inspect } = await game(t)
    let run = Run().fields
    for (let i = 0; i < 600 && run.distance < FINISH + 45; i++) {
        const next = course.find((g) => g.s > run.distance && (g.kind === "group" || g.kind === "ramp"))
        run = await tick({ dt: 0.1, drag: true, target: next?.x ?? 0 })
    }
    assert.ok(run.distance >= FINISH + 45)
    assert.equal(run.flock, capacity)
    assert.equal(run.recruited, capacity)
    assert.equal(run.broken, course.filter((g) => g.kind === "fort").length)
    assert.equal(run.jumps, course.filter((g) => g.kind === "ramp").length)
    const { birds, gates } = inspect()
    assert.equal(birds.length, capacity - 1)
    assert.equal(new Set(birds.map((b) => b.id)).size, birds.length)
    assert.ok(birds.every((b) => Math.abs(b.x) <= 9.4 + 1e-5 && b.lag > 0 && Number.isFinite(b.lag)))
    assert.ok(gates.every((g) => g.passed && g.hit === (course[g.index].kind !== "barrier")))
})
