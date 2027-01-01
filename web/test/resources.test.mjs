import { test } from "node:test"
import assert from "node:assert/strict"
import {
    App, Commands, Entity, Mut, Query, Res, ResMut, Schedule, Startup, Update, bundle, component,
    createWorld, f32, i32, plugin, resource, system, u32, u64,
} from "hemoglobin-engine"
import { Distance, Point, Speed, advance } from "./resource-worker.mjs"

async function setup(t) {
    const world = await createWorld()
    t.after(() => world.close())
    return world
}

test("plain and configured plugins deduplicate per declaration, startup can create bundles", async t => {
    const app = await App.new()
    t.after(() => app.close())
    const physics = plugin((app, value) => app.addResource(Speed({ value })))
    const target = bundle(x => [Point({ x })])
    const spawn = system({ commands: Commands }, ({ commands }) => commands.spawn(target(4)))
    const flight = plugin(app => {
        app.addResource(Distance())
        app.add(physics(2))
        app.addSystem(Startup, spawn)
        app.addSystem(Update, advance)
    })
    app.add(flight).add(flight).add(physics(7))
    assert.ok(app.hasPlugin(physics(8)))
    assert.equal(app.world.getResource(Speed).value, 2)
    const entities = system(Query(Entity, Point), rows => [...rows].map(([, p]) => p.x))
    assert.deepEqual(app.world.runSystem(entities), [])
    await app.update()
    await app.update()
    assert.deepEqual(app.world.runSystem(entities), [10])
    assert.equal(app.world.getResource(Distance).value, 4)
    assert.ok(app.world.getResource(Distance).thread > 0)
    assert.throws(() => app.addResource(Speed()), /before the first update/)
})

test("resource defaults, snapshots, replacement, per-world lifetime and no hidden entity", async t => {
    const w = await setup(t), other = await setup(t)
    const A = resource({ value: f32(0.1), n: u64(9n) })
    const B = resource({ value: f32, n: u64 }, { value: 2, n: 1n })
    w.insertResource(A())
    w.insertResource(B())
    assert.equal(w.hasResource(A), true)
    assert.equal(other.hasResource(A), false)
    const a = w.getResource(A)
    assert.equal(a.value, Math.fround(0.1))
    assert.equal(w.runSystem(system(Query(Entity), rows => [...rows].length)), 0)
    assert.throws(() => { a.value++ }, TypeError)
    w.insertResource(A({ value: 7 }))
    assert.equal(a.value, Math.fround(0.1))
    assert.equal(w.removeResource(A).value, 7)
    assert.equal(w.removeResource(A), undefined)
    assert.equal(w.getResource(B).n, 1n)
    assert.throws(() => w.runSystem(system({ missing: Res(A) }, () => {})), /Missing resource.*missing/)
    assert.throws(() => w.insertResource(B({ n: -1n })), /Expected u64/)
    assert.equal(w.getResource(B).n, 1n)
    assert.throws(() => Query(B), /component/)
    assert.throws(() => Res(Point), /resource/)
    assert.throws(() => system(Res(A), ResMut(A), () => {}), /only once/)
})

test("a failing system cannot publish commands, resource or component edits", async t => {
    const w = await setup(t)
    const Count = resource({ n: u32(1) })
    w.insertResource(Count())
    const e = w.spawn(Point())
    let escaped, staged
    const broken = system(Commands, ResMut(Count), Query(Mut(Point)), (cmd, value, points) => {
        cmd.despawn(e)
        cmd.spawn(Point({x: 4}))
        escaped = cmd
        for (const [p] of points) p.x++
        value.n = -1
    })
    assert.throws(() => w.runSystem(broken), /Expected u32/)
    assert.throws(() => escaped.spawn(Point()), /outside/)
    await assert.rejects(new Schedule().add(broken).run(w), /Expected u32/)
    assert.equal(w.getResource(Count).n, 1)
    assert.equal(w.get(e, Point).x, 0)
    w.runSystem(system(ResMut(Count), c => {
        c.n++
        staged = c
        assert.throws(() => w.getResource(Count), /during a system/)
    }))
    staged.n = 100
    assert.equal(w.getResource(Count).n, 2)
    assert.throws(() => w.runSystem(system(Res(Count), c => { c.n++ })), TypeError)
    assert.throws(() => w.runSystem(system(ResMut(Count), c => {
        c.n++
        throw new Error("aborted")
    })), /aborted/)
    assert.equal(w.getResource(Count).n, 2)
})

test("compatible reads overlap, writers exclude all readers and other writers", { timeout: 5000 }, async t => {
    const w = await setup(t)
    w.insertResource(Speed())
    const gate = Promise.withResolvers()
    let readers = 0, writing = false, overlap = false
    const read = () => system(Res(Speed), async speed => {
        readers++
        if (readers === 2) { overlap = true; gate.resolve() }
        assert.ok(!writing && Object.isFrozen(speed))
        await gate.promise
        readers--
    })
    const write = () => system({ speed: ResMut(Speed) }, async ({ speed }) => {
        assert.ok(!readers && !writing)
        writing = true
        await new Promise(resolve => setImmediate(resolve))
        speed.value++
        writing = false
    })
    await new Schedule(4).add(write()).add(read()).add(read()).add(write()).run(w)
    assert.ok(overlap)
    assert.equal(w.getResource(Speed).value, 5)
})

test("commands apply in order after the system and before the next dependent job", async t => {
    const w = await setup(t)
    const Flag = component({})
    const e = w.spawn(Point())
    const job = system(Commands, Query(Point), (cmd, rows) => {
        cmd.remove(e, Point)
        cmd.insert(e, Flag({}))
        cmd.spawn(Point({ x: 7 }))
        assert.deepEqual([...rows].map(([p]) => p.x), [0])
    })
    const next = system(Query(Point), rows => assert.deepEqual([...rows].map(([p]) => p.x), [7]))
    await new Schedule().add(next.after(job)).add(job).run(w)
    assert.ok(w.get(e, Flag))
    assert.throws(() => job.inWorker(import.meta.url, "job"), /owning thread/)
    w.runSystem(system(Commands, cmd => cmd.despawn(e)))
    assert.equal(w.alive(e), false)
})
