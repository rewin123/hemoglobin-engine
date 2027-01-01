import assert from "node:assert/strict"
import { test } from "node:test"
import {
    Added, Changed, Entity, Mut, Query, Removed, Schedule, With, Without,
    component, createWorld, entity, i32, mut, query, system,
} from "hemoglobin-engine"
import { Energy, Frozen, Health, Regen, heal, recharge } from "../examples/systems.js"

async function setup(t) {
    const world = await createWorld()
    t.after(() => world.close())
    return world
}

test("named inputs preserve the proposed change filters, row shape and return type", async t => {
    const world = await setup(t)
    const update = system({
        added: Query(Entity, Added(Health)),
        removed: Query(Entity, Removed(Health)),
        changed: Query(Mut(Health), Changed(Health)),
    }, ({ removed, changed, added }) => {
        for (const [health] of changed) health.hp += 10
        return [[...added], [...changed], [...removed]]
    })
    const hero = world.spawn(Health({ hp: 7 }))
    assert.deepEqual(world.runSystem(update), [[[hero]], [[{ hp: 17 }]], []])
    assert.deepEqual(world.runSystem(update), [[], [], []])
    world.insert(hero, Health({ hp: 25 }))
    assert.deepEqual(world.runSystem(update), [[], [[{ hp: 35 }]], []])
    assert.equal(world.get(hero, Health).hp, 35)
    world.remove(hero, Health)
    assert.deepEqual(world.runSystem(update), [[], [], [[hero]]])
})

test("inline filters may be interleaved with terms or chained, without adding columns", async t => {
    const w = await setup(t)
    const a = w.spawn(Health({ hp: 1 }), Regen({ amount: 2 }))
    w.spawn(Health({ hp: 5 }), Regen({ amount: 7 }), Frozen({}))
    w.spawn(Health({ hp: 9 }))
    const job = system({
        editable: Query(With(Health), Entity, Mut(Health), Without(Frozen), Regen).added(Health),
        all: query(entity, Health).with(Regen).without(Frozen),
        empty: Query(Added(Frozen)),
    }, ({ all, empty, editable }) => {
        const [[e, h, r]] = editable
        assert.equal(e, a)
        assert.ok(Object.isFrozen(r))
        h.hp += r.amount
        return [[...all], [...empty]]
    })
    assert.deepEqual(w.runSystem(job), [[[a, { hp: 3 }]], [[]]])
    assert.throws(() => Query(Health, Changed(Health), Mut(Health)), /Duplicate/)
    assert.throws(() => Changed(Mut(Health)), /Expected a component/)
    assert.throws(() => system({ wrong: Mut(Health) }, () => {}), /Expected a query/)
})

test("the positional form and the original API keep their behavior", async t => {
    const w = await setup(t)
    assert.equal(Entity, entity)
    const Position = component({ x: i32 })
    const Velocity = component({ dx: i32 })
    const e = w.spawn(Position({ x: 1 }), Velocity({ dx: 4 }))
    const move = system(Query(Mut(Position), Velocity), movers => {
        for (const [p, v] of movers) p.x += v.dx
    })
    w.runSystem(move)
    w.runSystem(system(query(mut(Position)), Query(Velocity), (targets, speeds) => {
        const [[speed]] = speeds
        for (const [p] of targets) p.x += speed.dx
    }))
    assert.equal(w.get(e, Position).x, 9)
    assert.equal(w.runSystem(system(() => 123)), 123)
})

test("binding captures the declaration once and allows any number of query names", async t => {
    const w = await setup(t)
    const e = w.spawn(Health({ hp: 1 }))
    const group = Object.fromEntries(Array.from({ length: 80 }, (_, i) => ["p" + i, Query(Mut(Health))]))
    group.terms = Query(Entity)
    const job = system(group, rows => {
        assert.deepEqual([...rows.terms], [[e]])
        for (let i = 0; i < 80; i++) for (const [h] of rows["p" + i]) h.hp++
    })
    group.terms = Query(Health)
    delete group.p0
    w.runSystem(job)
    assert.equal(w.get(e, Health).hp, 81)
})

test("named systems run in workers and schedule with positional systems", async t => {
    const w = await setup(t)
    const e = w.spawn(Health({ hp: 1 }), Energy({ amount: 2 }), Regen({ amount: 3 }))
    w.clearTrackers()
    const seen = []
    const observe = system({
        updated: Query(Entity, Changed(Health)),
        charged: Query(Energy, Changed(Energy)),
    }, ({ charged, updated }) => seen.push([[...updated], [...charged]]))
    const s = new Schedule(2).add(observe.after(heal)).add(heal).add(recharge.before(observe))
    await s.run(w)
    await s.run(w)
    assert.deepEqual(seen, [[[[e]], [[{ amount: 5 }]]], [[[e]], [[{ amount: 8 }]]]])
    assert.equal(w.get(e, Health).hp, 7)
    const wrong = system({ bad: Query(Mut(Health), Regen), all: Query(Health) }, () => {})
        .inWorker(new URL("../examples/systems.js", import.meta.url), "heal")
    await assert.rejects(new Schedule().add(wrong).run(w), /Mismatched worker query names/)
})

test("scheduler sees writes and change observers inside named groups", { timeout: 5000 }, async t => {
    const w = await setup(t)
    const e = w.spawn(Health({ hp: 2 }))
    let active = 0
    const writer = system({ list: Query(Entity), data: Query(Mut(Health)) }, async ({ data }) => {
        assert.equal(active++, 0)
        await new Promise(resolve => setImmediate(resolve))
        for (const [h] of data) h.hp++
        active--
    })
    const observer = system({ data: Query(Entity, Changed(Health)) }, async ({ data }) => {
        assert.equal(active++, 0)
        await new Promise(resolve => setImmediate(resolve))
        assert.deepEqual([...data], [[e]])
        active--
    })
    await new Schedule(2).add(writer).add(observer).run(w)
    assert.equal(w.get(e, Health).hp, 3)
})
