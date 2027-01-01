import assert from "node:assert/strict"
import { test } from "node:test"
import { readFile } from "node:fs/promises"
import {
    World, bool, component, createWorld, entity, f32, f64, i32, i64, mut, query, system, u32, u64,
} from "hemoglobin-engine"

const Health = component({ hp: i32 })
const Regen = component({ amount: i32 })
const Frozen = component({})
const module = await WebAssembly.compile(await readFile(new URL("../dist/hb.wasm", import.meta.url)))

function setup(t) {
    const world = new World(module)
    t.after(() => world.close())
    return world
}

test("the public example works across calls and a changed filter", async t => {
    const world = await createWorld()
    t.after(() => world.close())
    const heal = system(query(mut(Health), Regen).without(Frozen), heroes => {
        for (const [health, regen] of heroes) health.hp += regen.amount
    })
    world.runSystem(heal)
    const a = world.spawn(Health({ hp: 80 }), Regen({ amount: 5 }))
    const b = world.spawn(Health({ hp: 25 }), Frozen({}), Regen({ amount: 1 }))
    world.runSystem(heal)
    assert.deepEqual(world.get(a, Health), { hp: 85 })
    assert.deepEqual(world.get(b, Health), { hp: 25 })
    assert.deepEqual(world.remove(b, Frozen), {})
    assert.deepEqual(world.remove(a, Regen), { amount: 5 })
    assert.equal(world.remove(a, Regen), undefined)
    world.runSystem(heal)
    assert.equal(world.get(b, Health).hp, 26)
    assert.equal(world.get(a, Health).hp, 85)
    assert.equal(world.insert(a, Regen({ amount: 7 })), true)
    world.runSystem(heal)
    assert.equal(world.get(a, Health).hp, 92)
})

test("runtime component identities, stale handles and empty entities", t => {
    const w = setup(t), other = setup(t)
    const clone = component({ hp: i32 })
    const a = w.spawn(Health({ hp: 2 }), clone({ hp: 10 }), Health({ hp: 4 }))
    const b = other.spawn(Health({ hp: 7 }))
    assert.equal(w.get(a, Health).hp, 4)
    assert.equal(w.get(a, clone).hp, 10)
    assert.equal(other.alive(a), false)
    assert.equal(w.despawn(b), false)
    assert.ok(w.despawn(a))
    const next = w.spawn()
    assert.equal(a.index, next.index)
    assert.equal(w.alive(a), false)
    assert.equal(w.insert(a, Health({ hp: 100 })), false)
    assert.equal(w.despawn(a), false)
    assert.equal(w.get(next, Health), undefined)
    assert.equal(w.get(next, clone), undefined)
    const marked = w.spawn(Frozen({}))
    assert.deepEqual(w.runSystem(system(query(entity).without(Frozen), q => [...q])), [[next]])
    assert.deepEqual(w.runSystem(system(query(entity, Frozen), q => [...q])), [[marked, {}]])
    assert.equal(w.runSystem(system(() => 123)), 123)
    w.close()
    assert.equal(w.alive(next), false)
    assert.throws(() => w.spawn(), /closed/)
    assert.equal(other.get(b, Health).hp, 7)
})

test("multiple queries share edits, including repeated iteration and entity lookups", t => {
    const w = setup(t)
    const a = w.spawn(Health({ hp: 1 }), Regen({ amount: 2 }), Frozen({}))
    const run = system(
        query(entity, mut(Health), Regen, Frozen),
        query(Health).with(Regen, Frozen),
        query(mut(Health)),
        query(Health),
        (first, second, third, fourth) => {
            for (const [e, h, r] of first) {
                assert.equal(e, a)
                h.hp += r.amount
                assert.equal(w.get(e, Health).hp, 3)
                assert.equal([...second][0][0].hp, 3)
                for (const [v] of third) v.hp *= 2
                assert.equal(h.hp, 6)
            }
            assert.equal([...second][0][0].hp, 6)
            return [...fourth][0][0].hp
        },
    )
    assert.equal(w.runSystem(run), 6)
    assert.equal(w.get(a, Health).hp, 6)
    const many = Array.from({ length: 65 }, () => query(mut(Health)))
    w.runSystem(system(...many, (...queries) => {
        for (const q of queries) for (const [h] of q) h.hp++
    }))
    assert.equal(w.get(a, Health).hp, 71)
})

test("invalid or interrupted systems cannot publish partial edits", t => {
    const w = setup(t)
    const a = w.spawn(Health({ hp: 1 }), Regen({ amount: 2 }))
    const edit = fn => w.runSystem(system(query(mut(Health), mut(Regen)), q => {
        for (const [h, r] of q) {
            h.hp = 42
            return fn(r)
        }
    }))
    assert.throws(() => edit(r => { r.amount = 0x80000000 }), /i32/)
    assert.throws(() => edit(() => { throw Error("cancel") }), /cancel/)
    assert.throws(() => edit(() => w.despawn(a)), /during a system/)
    assert.throws(() => edit(() => w.close()), /during a system/)
    assert.throws(() => edit(() => w.runSystem(system(() => 1))), /during a system/)
    assert.throws(() => edit(() => Promise.resolve()), /synchronous/)
    assert.equal(w.get(a, Health).hp, 1)
    assert.equal(w.get(a, Regen).amount, 2)
    assert.throws(() => query(Health, mut(Health)), /Duplicate/)
    assert.throws(() => w.runSystem(system(query(Health), q => {
        for (const [h] of q) h.hp++
    })), TypeError)
    const expired = w.runSystem(system(query(Health), q => q))
    assert.throws(() => [...expired], /outside/)
    const detached = w.runSystem(system(query(mut(Health)), q => [...q][0][0]))
    detached.hp = 500
    assert.equal(w.get(a, Health).hp, 1)
})

test("multi-field encoding, integer bounds and identical layouts", t => {
    const w = setup(t)
    const State = component({ a: i32, b: i64, c: f32, d: f64, e: bool, f: u64, g: u32 })
    const data = { a: -2147483648, b: -(1n << 63n), c: 1.25, d: Math.PI, e: false, f: (1n << 64n) - 1n, g: 4294967295 }
    const a = w.spawn(State(data))
    assert.deepEqual(w.get(a, State), data)
    w.runSystem(system(query(mut(State)), q => {
        for (const [s] of q) { s.b++; s.e = true; s.c = 1.1 }
    }))
    assert.deepEqual(w.get(a, State), { ...data, b: data.b + 1n, e: true, c: Math.fround(1.1) })
    assert.throws(() => w.spawn(State({ ...data, f: -1n })), /u64/)
    assert.throws(() => w.insert(a, Health({ hp: 0.5 })), /i32/)
    assert.throws(() => w.insert(a, State({ ...data, d: Infinity })), /f64/)
    assert.throws(() => w.spawn(Health({})), /fields/)
    assert.equal(w.runSystem(system(query(entity), q => [...q].length)), 1)
})

test("memory growth and sparse edits preserve batch ordering", t => {
    const w = setup(t)
    const ids = Array.from({ length: 8192 }, (_, hp) => w.spawn(Health({ hp }), Regen({ amount: 1 })))
    for (let i = 0; i < ids.length; i += 3) w.remove(ids[i], Regen)
    for (let i = 0; i < ids.length; i += 7) w.despawn(ids[i])
    const check = system(query(entity, mut(Health), Regen), rows => {
        for (const [id, health, regen] of rows) {
            assert.equal(health.hp, id.index)
            health.hp += regen.amount
        }
    })
    w.runSystem(check)
    for (let i = 0; i < ids.length; i++) {
        const expected = i % 7 === 0 ? undefined : i + Number(i % 3 !== 0)
        assert.equal(w.get(ids[i], Health)?.hp, expected)
    }
})
