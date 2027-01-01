import assert from "node:assert/strict"
import { test } from "node:test"
import {
    App, PreStartup, Startup, PostStartup, First, PreUpdate, Update, PostUpdate, Last,
    Changed, Query, system,
} from "hemoglobin-engine"
import { Left, Right, Shared, left, right } from "./workers.mjs"

async function setup(t) {
    const app = await App.new()
    t.after(() => app.close())
    return app
}

test("plugins build once per app, including recursive dependencies and factories", async t => {
    const calls = []
    function scene() {
        return { name: "scene", build(app) {
            calls.push("scene")
            app.world.spawn(Shared({ value: 1 }))
            app.add(new Motion())
        } }
    }
    class Motion {
        build(app) {
            calls.push("motion")
            app.add(scene())
        }
    }
    const app = await setup(t)
    const other = await setup(t)
    const extra = { build() { calls.push("extra") } }
    app.add(scene()).add(scene()).add(new Motion()).add(extra).add(extra)
    assert.ok(app.hasPlugin(new Motion()) && app.hasPlugin(scene()))
    assert.equal(other.hasPlugin(scene()), false)
    assert.deepEqual(calls, ["scene", "motion", "extra"])
    other.add(new Motion())
    assert.deepEqual(calls, ["scene", "motion", "extra", "motion", "scene"])
    const read = system(Query(Shared), rows => [...rows].length)
    assert.equal(app.world.runSystem(read), 1)
    await app.run()
    assert.throws(() => app.add(extra), /before the first update/)
    assert.throws(() => app.addSystem(Update, read), /before the first update/)
})

test("startup runs once before frame stages, in stage order", async t => {
    const app = await setup(t)
    const once = [PreStartup, Startup, PostStartup]
    const frame = [First, PreUpdate, Update, PostUpdate, Last]
    const seen = []
    for (const stage of [...once, ...frame].reverse()) app.addSystem(stage, system(() => seen.push(stage)))
    await app.run()
    await app.update()
    assert.deepEqual(seen, [...once, ...frame, ...frame])
})

test("systems from separate plugins share dependencies, workers and change tracking", async t => {
    const app = await setup(t)
    const seen = []
    const observe = system(Query(Left, Right, Changed(Left)), rows => {
        for (const [l, r] of rows) {
            assert.ok(l.thread > 0 && r.thread > 0 && l.thread !== r.thread)
            seen.push([l.value, r.value])
        }
    })
    app.add({ build(app) {
        app.world.spawn(Left({ value: 1, thread: 0 }), Right({ value: 2, thread: 0 }), Shared({ value: 3 }))
        app.addSystem(Update, observe.after(left))
    } })
    app.add({ build(app) {
        app.addSystem(Update, right.before(observe)).addSystem(Update, left)
    } })
    await app.update()
    await app.update()
    assert.deepEqual(seen, [[4, 5], [7, 8]])
})

test("check every stage before any startup writes and allow fixing missing dependencies", async t => {
    const app = await setup(t)
    const seen = []
    const a = system(() => seen.push("a"))
    const b = system(() => seen.push("b"))
    app.addSystem(Startup, a).addSystem(Last, b.after(a))
    await assert.rejects(app.update(), /Missing system/)
    assert.deepEqual(seen, [])
    app.addSystem(Last, a)
    await app.update()
    assert.deepEqual(seen, ["a", "a", "b"])
})

test("a frame holds the world, releases it on failure and keeps completed startup", async t => {
    const app = await setup(t)
    let starts = 0, frames = 0
    app.addSystem(Startup, system(() => starts++))
    app.addSystem(Update, system(() => {
        if (frames++ === 0) throw new Error("failed frame")
    }))
    const first = app.update()
    assert.throws(() => app.close(), /while updating/)
    assert.throws(() => app.world.spawn(), /during a system/)
    await assert.rejects(app.run(), /already running/)
    await assert.rejects(first, /failed frame/)
    app.world.spawn()
    await app.update()
    assert.deepEqual([starts, frames], [1, 2])
    app.close()
    await assert.rejects(app.update(), /closed/)
    assert.throws(() => app.world.spawn(), /closed/)
})

test("a build failure prevents running a partially configured app", async t => {
    const app = await setup(t)
    let nested
    assert.throws(() => app.add({ build(app) {
        nested = app.update()
        assert.throws(() => app.close(), /building/)
        throw new Error("bad configuration")
    } }), /bad configuration/)
    await assert.rejects(nested, /during plugin build/)
    await assert.rejects(app.update(), /build failed/)
    const other = await setup(t)
    assert.throws(() => other.add({ async build() {} }), /synchronous/)
})

test("failed startup resumes at the unfinished stage before running a frame", async t => {
    const app = await setup(t)
    const calls = []
    let attempts = 0
    app.addSystem(PreStartup, system(() => calls.push("prepare")))
    app.addSystem(Startup, system(() => {
        calls.push("load")
        if (attempts++ === 0) throw new Error("load failed")
    }))
    app.addSystem(PostStartup, system(() => calls.push("ready")))
    app.addSystem(Update, system(() => calls.push("frame")))
    await assert.rejects(app.update(), /load failed/)
    assert.deepEqual(calls, ["prepare", "load"])
    await app.update()
    await app.update()
    assert.deepEqual(calls, ["prepare", "load", "load", "ready", "frame", "frame"])
})
