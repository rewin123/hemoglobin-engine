import assert from "node:assert/strict"
import { test } from "node:test"
import { component, createWorld, entity, i32, mut, query, Schedule, system } from "hemoglobin-engine"
import { Left, Right, Shared, left, right, broken } from "./workers.mjs"
import { Health, Energy, Frozen, Regen, heal, recharge } from "../examples/systems.js"

async function setup(t) {
    const world = await createWorld()
    t.after(() => world.close())
    return world
}

test("independent jobs use distinct worker threads and publish before successors", async t => {
    const w = await setup(t)
    const e = w.spawn(Left({ value: 1, thread: 0 }), Right({ value: 2, thread: 0 }), Shared({ value: 3 }))
    const seen = []
    const observe = system(query(Left, Right), rows => {
        const [[l, r]] = rows
        assert.ok(l.thread > 0 && r.thread > 0 && l.thread !== r.thread)
        seen.push([l.value, r.value])
    })
    const s = new Schedule(2).add(observe.after(left)).add(right.before(observe)).add(left)
    await s.run(w)
    w.insert(e, Shared({ value: 4 }))
    await s.run(w)
    assert.deepEqual(seen, [[4, 5], [8, 9]])
})

test("worker example applies filters and keeps the original query identities", async t => {
    const w = await setup(t)
    const a = w.spawn(Health({ hp: 1 }), Regen({ amount: 2 }), Energy({ amount: 3 }))
    const b = w.spawn(Health({ hp: 10 }), Regen({ amount: 2 }), Frozen({}))
    await new Schedule().add(heal).add(recharge).run(w)
    assert.equal(w.get(a, Health).hp, 3)
    assert.equal(w.get(a, Energy).amount, 5)
    assert.equal(w.get(b, Health).hp, 10)
})

test("completion immediately unlocks successors, simultaneous readers and filter-only jobs", { timeout: 5000 }, async t => {
    const w = await setup(t)
    const Flag = component({})
    const gate = Promise.withResolvers()
    const started = []
    const a = system(query(Shared), async () => {
        started.push("a")
        await gate.promise
    })
    const b = system(query(Shared), query(entity).with(Flag), () => started.push("b"))
    const c = system(query(mut(Flag)), () => {
        started.push("c")
        gate.resolve()
    })
    await new Schedule(2).add(a).add(c.after(b)).add(b.before(c)).run(w)
    assert.equal(started.length, 3)
    assert.ok(started.indexOf("b") < started.indexOf("c"))
})

test("write/read and write/write exclude across every query, with no fixed order", async t => {
    const w = await setup(t)
    const e = w.spawn(Shared({ value: 0 }))
    let readers = 0, writing = false
    const pause = () => new Promise(resolve => setImmediate(resolve))
    const writer = () => system(query(entity), query(mut(Shared)), query(Shared), async (_, edits, reads) => {
        assert.ok(!writing && !readers)
        writing = true
        for (const [s] of edits) s.value++
        await pause()
        assert.ok([...reads][0][0].value > 0)
        writing = false
    })
    const reader = () => system(query(Shared), async () => {
        assert.ok(!writing)
        readers++
        await pause()
        assert.ok(!writing)
        readers--
    })
    await new Schedule(4).add(writer()).add(reader()).add(reader()).add(writer()).run(w)
    assert.equal(w.get(e, Shared).value, 2)
})

test("invalid DAGs fail before side effects, additions invalidate the plan", async t => {
    const w = await setup(t)
    let calls = 0
    const a = system(() => calls++), b = system(() => calls++), c = system(() => calls++)
    await new Schedule().run(w)
    const schedule = new Schedule().add(a.after(b))
    await assert.rejects(schedule.run(w), /Missing/)
    await assert.rejects(new Schedule().add(c).add(a.after(b)).add(b.after(a)).run(w), /Cycle/)
    await assert.rejects(new Schedule().add(a.before(a)).run(w), /Cycle/)
    await assert.rejects(new Schedule().add(a).add(a).run(w), /Duplicate/)
    assert.equal(calls, 0)
    await schedule.add(b).run(w)
    await schedule.add(c).run(w)
    assert.equal(calls, 5)
})

test("world stays locked until errors drain, no leaking queries or partial writes", async t => {
    const w = await setup(t)
    const e = w.spawn(Left({ thread: 0, value: 1 }))
    let ran = false, escaped
    const dependent = system(() => { ran = true })
    const bad = new Schedule(2).add(broken).add(dependent.after(broken))
    const run = bad.run(w)
    assert.throws(() => w.close(), /during a system/)
    assert.throws(() => w.get(e, Left), /declared query/)
    assert.throws(() => w.spawn(), /during a system/)
    await assert.rejects(bad.run(w), /during a system/)
    await assert.rejects(run, /Worker interrupted/)
    assert.equal(w.get(e, Left).value, 1)
    assert.equal(ran, false)
    const invalid = system(query(mut(Left)), async rows => {
        escaped = rows
        for (const [l] of rows) l.value = NaN
    })
    await assert.rejects(new Schedule().add(invalid).run(w), /Expected i32/)
    assert.throws(() => [...escaped], /outside/)
    assert.equal(w.get(e, Left).value, 1)
    assert.ok(w.despawn(e))
})

test("failed jobs drain their siblings before the world can be reused", async t => {
    const w = await setup(t)
    const release = Promise.withResolvers()
    const failing = system(async () => { throw new Error("local failure") })
    const independent = system(query(mut(Shared)), async rows => {
        await release.promise
        for (const [s] of rows) s.value++
    })
    const e = w.spawn(Shared({ value: 1 }))
    const result = assert.rejects(new Schedule(2).add(independent).add(failing).run(w), /local failure/)
    await new Promise(resolve => setImmediate(resolve))
    assert.throws(() => w.close(), /during a system/)
    release.resolve()
    await result
    assert.equal(w.get(e, Shared).value, 2)
})
