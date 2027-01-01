import { test } from "node:test"
import assert from "node:assert/strict"
import {
    BloodGroup, bloodSystem, component, createWorld, f32, i32, Schedule,
    Transform, LinearVelocity, system, Query, Entity, Changed,
} from "hemoglobin-engine"
import { loadCompiler } from "hemoglobin-engine/compiler"
import { flight } from "../examples/showcase/bench.js"

const cc = await loadCompiler()

test("replace a running system without moving rows or losing the old implementation on error", () => {
    const group = new BloodGroup(3, cc.compile(flight))
    const p = group.data("Transform")
    group.data("LinearVelocity").set([1,2,3, 0,1,0, 4,5,6])
    group.step(.5)
    assert.deepEqual(Array.from(p.slice(20,23)), [2,2.5,3])
    group.replace(cc.compile(flight.replace("* 1.0", "* 2.0")))
    assert.equal(group.data("Transform"), p)
    assert.throws(() => group.replace(cc.compile(flight.replaceAll("LinearVelocity", "Velocity"))), /signature/)
    assert.throws(() => group.replace(cc.compile(flight.replace("v.x", "v.unknown"))), SyntaxError)
    assert.throws(() => group.step(NaN), /finite/)
    assert.throws(() => group.step(.2,.3), /finite/)
    group.step(.5)
    assert.deepEqual(Array.from(p.slice(20,23)), [6,5,6])
    assert.equal(p[11], 1)
    group.close()
    assert.throws(() => group.step(1), /closed/)
    assert.throws(() => group.replace(cc.compile(flight)), /closed/)
    assert.throws(() => new BloodGroup(-1, cc.compile(flight)), /size/)
    new BloodGroup(0, cc.compile(flight)).step(1)
})

test("compile multiple queries, run through a schedule and update sparse World membership", async t => {
    const w = await createWorld()
    t.after(() => w.close())
    const Fuel = component({ amount: f32(10) })
    const fly = cc.compileQueries(`
@derive(System)
pub fn travel(
    fleet: Query<(Mut<Transform>, LinearVelocity)>,
    reserve: Query<Mut<Fuel>>,
    dt: f32
) {
    fleet.each { mut p, v =>
        p.translation.x += v.x * dt
    }
    reserve.each { mut fuel =>
        fuel.amount -= dt
    }
}`, { components: { Fuel: ["amount"] } })
    assert.equal(fly.length, 2)
    const a = w.spawn(Transform({x:3}), LinearVelocity({x:2}), Fuel())
    const b = w.spawn(Transform(), Fuel())
    const c = w.spawn(Fuel())
    const changed = system(Query(Entity, Changed(Transform)), rows => Array.from(rows, ([e]) => e))
    w.clearTrackers()
    let dt = .5
    const move = bloodSystem(fly, { Transform, LinearVelocity, Fuel }, () => [dt])
    await new Schedule().add(move).run(w)
    assert.deepEqual(w.runSystem(changed), [a])
    assert.equal(w.get(a, Transform).x, 4)
    assert.equal(w.get(b, Transform).x, 0)
    assert.equal(w.get(c, Fuel).amount, 9.5)
    w.insert(b, LinearVelocity({ x: 8 }))
    w.despawn(c)
    dt = 1
    w.runSystem(move)
    assert.equal(w.get(b, Transform).x, 8)
    assert.equal(w.get(b, Fuel).amount, 8.5)
    assert.throws(() => bloodSystem(fly, { Transform, LinearVelocity }), /Missing/)
    assert.throws(() => bloodSystem(fly, { Transform, LinearVelocity, Fuel: component({ amount: i32(10) }) }), /Incompatible/)
})

test("SIMD query across the World bridge preserves signed lanes and packed Transform neighbors", async t => {
    const { Vec2i, Vec3 } = await import("hemoglobin-engine")
    const w = await createWorld()
    t.after(() => w.close())
    const program = cc.compileQueries(`@derive(System)
pub fn tick(birds: Query<(Mut<Transform>, LinearVelocity)>, grid: Query<Mut<Vec2i>>, dt: f32) {
    birds.each { mut p, v => p.translation += v * dt }
    grid.each { mut a => a += a }
}`)
    const v = Vec2i(0x40000000, -13)
    const a = w.spawn(Vec2i.component(v), Transform({ sx: 9 }), LinearVelocity(Vec3(2,3,4)))
    const b = w.spawn(Vec2i.component(Vec2i(12, 34)))
    w.runSystem(bloodSystem(program, { Vec2i: Vec2i.component, Transform, LinearVelocity }, () => [2]))
    assert.deepEqual(w.get(a, Vec2i.component), Vec2i(-2147483648, -26))
    assert.deepEqual(w.get(b, Vec2i.component), Vec2i(24, 68))
    const pos = w.get(a, Transform)
    assert.deepEqual(pos.translation, Vec3(4, 6, 8))
    assert.equal(pos.sx, 9)
    assert.equal(pos.qx, 0)
    const integers = new BloodGroup(2, program[1])
    assert.ok(integers.data("Vec2i") instanceof Int32Array)
    const source = `@derive(System)
pub fn tick(rows: Query<Mut<Grid>>, dt: f32) {
    rows.each { mut a => a += a }
}`
    const grid = kind => cc.compile(source, { components: { Grid: { fields: ["x","y"], kind } } })
    const custom = new BloodGroup(1, grid("i32"))
    assert.throws(() => custom.replace(grid("f32")), /signature/)
    custom.close()
    integers.close()
})
