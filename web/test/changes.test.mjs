import assert from "node:assert/strict"
import { test } from "node:test"
import { component, createWorld, entity, i32, mut, query, Schedule, system } from "hemoglobin-engine"
import { Left, Shared, changedWorker } from "./workers.mjs"

const Health = component({ hp: i32 })
const Regen = component({ amount: i32 })
const Frozen = component({})
const observe = () => system(
    query(entity).added(Health),
    query(Health).changed(Health),
    query(entity).removed(Health),
    (added, changed, removed) => [[...added], [...changed].map(([h]) => h.hp), [...removed]],
)

async function setup(t) {
    const w = await createWorld()
    t.after(() => w.close())
    return w
}

test("filters select slots without adding data, per observer and per world", async t => {
    const w = await setup(t), other = await setup(t)
    const a = observe(), b = observe()
    const empty = [[], [], []]
    assert.deepEqual(w.runSystem(a), empty)
    const e = w.spawn(Health({ hp: 4 }))
    assert.deepEqual(w.runSystem(a), [[[e]], [4], []])
    assert.deepEqual(w.runSystem(a), empty)
    w.insert(e, Health({ hp: 5 }))
    assert.deepEqual(w.runSystem(a), [[], [5], []])
    assert.deepEqual(w.runSystem(b), [[[e]], [5], []])
    const f = other.spawn(Health({ hp: 9 }))
    assert.deepEqual(other.runSystem(a), [[[f]], [9], []])
    assert.deepEqual(w.runSystem(a), empty)
    w.remove(e, Health)
    assert.deepEqual(w.runSystem(a), [[], [], [[e]]])
    assert.deepEqual(w.runSystem(a), empty)
    assert.deepEqual(w.runSystem(b), [[], [], [[e]]])
    assert.deepEqual(w.runSystem(system(query(Health).removed(Health), q => [...q])), [])
    w.insert(e, Health({ hp: 7 }))
    assert.deepEqual(w.runSystem(a), [[[e]], [7], []])
    w.clearTrackers()
    assert.deepEqual(w.runSystem(observe()), empty)
})

test("only mutable rows actually yielded are tracked, filters compose and tags have no columns", async t => {
    const w = await setup(t)
    const a = w.spawn(Health({ hp: 1 }), Regen({ amount: 3 }))
    const b = w.spawn(Health({ hp: 2 }), Regen({ amount: 4 }))
    const c = w.spawn(Health({ hp: 3 }), Frozen({}))
    w.clearTrackers()
    const changed = system(query(entity).changed(Health), q => [...q])
    w.runSystem(system(query(Health), q => [...q]))
    assert.deepEqual(w.runSystem(changed), [])
    w.runSystem(system(query(mut(Health), Regen).without(Frozen), rows => {
        for (const [hp, regen] of rows) {
            hp.hp += regen.amount
            break
        }
    }))
    assert.deepEqual(w.runSystem(changed), [[a]])
    w.insert(b, Frozen({}))
    w.remove(c, Frozen)
    const check = system(
        query(entity).changed(Health).with(Regen).without(Frozen),
        query().added(Frozen).changed(Frozen),
        query(entity).removed(Frozen).without(Frozen),
        query(entity).changed(Regen),
        (hit, tags, gone, reads) => [[...hit], [...tags], [...gone], [...reads]],
    )
    assert.deepEqual(w.runSystem(check), [[[a]], [[]], [[c]], []])
    assert.deepEqual(w.runSystem(check), [[], [], [], []])
})

test("despawn, stale handles and slot reuse never leak old revisions", async t => {
    const w = await setup(t)
    const e = w.spawn(Health({ hp: 1 }))
    w.remove(e, Health)
    w.despawn(e)
    const f = w.spawn()
    assert.equal(f.index, e.index)
    assert.equal(w.insert(e, Health({ hp: 2 })), false)
    const check = observe()
    assert.deepEqual(w.runSystem(check), [[], [], []])
    w.insert(f, Health({ hp: 3 }))
    w.remove(f, Health)
    w.insert(f, Health({ hp: 4 }))
    assert.deepEqual(w.runSystem(check), [[[f]], [4], []])
    w.despawn(f)
    w.spawn()
    assert.deepEqual(w.runSystem(observe()), [[], [], []])
})

test("a failed observer neither publishes edits nor advances its cursor", async t => {
    const w = await setup(t)
    const e = w.spawn(Health({ hp: 5 }))
    let invalid = true
    const update = system(query(mut(Health)).added(Health), q => {
        for (const [h] of q) h.hp = invalid ? NaN : 6
    })
    assert.throws(() => w.runSystem(update), /Expected i32/)
    assert.equal(w.get(e, Health).hp, 5)
    invalid = false
    w.runSystem(update)
    assert.equal(w.get(e, Health).hp, 6)
    w.clearTrackers()
    const broken = system(query(mut(Health)), q => {
        for (const [h] of q) h.hp++
        throw new Error("cancel")
    })
    assert.throws(() => w.runSystem(broken), /cancel/)
    assert.deepEqual(w.runSystem(observe()), [[], [], []])
})

test("dependent worker filters see committed revisions and skip unchanged slots on later runs", async t => {
    const w = await setup(t)
    const e = w.spawn(Shared({ value: 1 }), Left({ thread: 0, value: 2 }))
    w.clearTrackers()
    const edit = system(query(mut(Shared)).added(Frozen), rows => {
        for (const [value] of rows) value.value++
    })
    const seen = []
    const observeLeft = system(query(entity).changed(Left), rows => seen.push([...rows]))
    const s = new Schedule(3).add(changedWorker.after(edit)).add(edit).add(observeLeft.after(changedWorker))
    await s.run(w)
    w.insert(e, Frozen({}))
    await s.run(w)
    await s.run(w)
    assert.ok(w.get(e, Left).thread > 0)
    assert.equal(w.get(e, Left).value, 3)
    assert.deepEqual(seen, [[], [[e]], []])
})

test("a system sees a stable selection and skips its own edits on the next run", async t => {
    const w = await setup(t)
    const e = w.spawn(Health({ hp: 1 }))
    const edit = system(query(mut(Health)), query(Health).changed(Health), (data, updates) => {
        for (const [h] of data) h.hp++
        return [...updates].map(([h]) => h.hp)
    })
    assert.deepEqual(w.runSystem(edit), [2])
    assert.deepEqual(w.runSystem(edit), [])
    w.insert(e, Health({ hp: 9 }))
    assert.deepEqual(w.runSystem(edit), [10])
})

test("change metadata waits for writers while a presence-only filter can run concurrently", { timeout: 5000 }, async t => {
    const w = await setup(t)
    const e = w.spawn(Health({ hp: 1 }))
    const release = Promise.withResolvers()
    const started = Promise.withResolvers()
    let writing = false, overlap = false
    const writer = system(query(mut(Health)), async rows => {
        writing = true
        started.resolve()
        for (const [h] of rows) h.hp++
        await release.promise
        writing = false
    })
    const watch = system(query(entity).changed(Health), async () => {
        assert.equal(writing, false)
        await new Promise(resolve => setImmediate(resolve))
        assert.equal(writing, false)
    })
    const presence = system(query(entity).added(Health), async rows => {
        assert.deepEqual([...rows], [[e]])
        await started.promise
        overlap = writing
        release.resolve()
    })
    await new Schedule(3).add(writer).add(watch).add(presence).run(w)
    assert.equal(overlap, true)
})
