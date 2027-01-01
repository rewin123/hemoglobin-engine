import { test } from "node:test"
import assert from "node:assert/strict"
import {
    Vec2, Vec3, Vec4, Vec2i, Vec3i, Vec4i,
    LinearVelocity, Transform, createWorld, system, Query, Mut, bloodSystem,
} from "hemoglobin-engine"
import { loadCompiler } from "hemoglobin-engine/compiler"
import { layout } from "../dist/component.js"

const families = { Vec2, Vec3, Vec4, Vec2i, Vec3i, Vec4i }

test("factories return plain values and each packed schema has an independent identity", () => {
    const types = new Set([LinearVelocity])
    for (const [name, V] of Object.entries(families)) {
        const width = Number(name[3])
        const keys = [..."xyzw"].slice(0, width)
        const value = V(...[1, 2, 3, 4].slice(0, width))
        assert.equal(Object.getPrototypeOf(value), Object.prototype)
        assert.deepEqual(Object.keys(value), keys)
        assert.deepEqual(Object.values(value), [1, 2, 3, 4].slice(0, width))
        assert.deepEqual(V.component(value).fields, value)
        assert.deepEqual(V.component().fields, V())
        assert.equal(layout(V.component).words * 4, width * 4)
        assert.deepEqual(Object.keys(V.component.schema), keys)
        assert.ok(Object.values(V.component.schema).every(v => v === (name.endsWith("i") ? "i32" : "f32")))
        assert.equal(typeof V.cross, width === 3 ? "function" : "undefined")
        assert.equal(types.has(V.component), false)
        types.add(V.component)
    }
})

test("SIMD operations preserve binary32 rounding, dot order and signed zero", () => {
    const f = Math.fround
    const a = [0.1, 257.35, -4.25, 3.33]
    const b = [-8.81, 0.02, -0.5, 4.5]
    for (const V of [Vec2, Vec3, Vec4]) {
        const p = V(...a), q = V(...b)
        const xs = Object.values(p), ys = Object.values(q)
        assert.deepEqual(xs, a.slice(0, xs.length).map(f))
        assert.deepEqual(V.add(p, q), V(...xs.map((x, i) => x + ys[i])))
        assert.deepEqual(V.sub(p, q), V(...xs.map((x, i) => x - ys[i])))
        assert.deepEqual(V.scale(p, 0.3), V(...xs.map(x => x * f(0.3))))
        const products = xs.map((x, i) => f(x * ys[i]))
        assert.deepEqual(V.mul(p, q), V(...products))
        assert.equal(V.dot(p, q), products.reduce((total, n) => f(total + n)))
        assert.deepEqual(p, V(...a))
        assert.deepEqual(q, V(...b))
    }
    assert.deepEqual(Vec3.cross(Vec3(1, 2, 3), Vec3(4, 5, 6)), Vec3(-3, 6, -3))
    assert.equal(Vec3.dot(Vec3(2 ** 24, 1, -(2 ** 24)), Vec3(1, 1, 1)), 0)
    assert.equal(Vec2.dot(Vec2(-0, -0), Vec2(1, 1)), -0)
    assert.equal(Vec2.dot(Vec4(1, 2, 100, 100), Vec4(3, 4, 100, 100)), 11)
    assert.equal(Vec3.dot(Vec4(1, 2, 3, 100), Vec4(4, 5, 6, 100)), 32)
})

test("SIMD integer operations wrap both products and sums modulo 2^32", () => {
    const max = 0x7fffffff, min = -0x80000000
    for (const V of [Vec2i, Vec3i, Vec4i]) {
        const a = V(max, min, max, max), b = V(max, -1, max, 2)
        assert.deepEqual(V.add(a, b), V(-2, max, -2, min + 1))
        assert.deepEqual(V.sub(a, b), V(0, min + 1, 0, max - 2))
        assert.deepEqual(V.mul(a, b), V(1, min, 1, -2))
        assert.deepEqual(V.scale(a, max), V(1, min, 1, 1))
        assert.equal(V.dot(a, b), Object.values(V.mul(a, b)).reduce((x, y) => (x + y) | 0))
        assert.deepEqual(V(0xffffffff, 0x100000000), V(-1, 0))
        assert.throws(() => V(0.5), /integer/)
        assert.throws(() => V.scale(a, 0.25), /integer/)
        assert.throws(() => V.add({ ...a, x: NaN }, b), /integer/)
    }
    assert.deepEqual(Vec3i.cross(Vec3i(max, 0, 0), Vec3i(0, max, 0)), Vec3i(0, 0, 1))
})

test("nested vector operations in a property getter cannot clobber the outer operands", () => {
    const other = {
        x: 4, y: 5,
        get z() {
            return Vec3.dot(Vec3(2, 2, 2), Vec3(1, 1, 1))
        },
    }
    assert.deepEqual(Vec3.add({ x: 1, y: 2, z: 3 }, other), Vec3(5, 7, 9))
})

test("native transform, velocity, plain objects and a separate Vec3 component coexist", async t => {
    const w = await createWorld()
    t.after(() => w.close())
    const id = w.spawn(
        Transform({ translation: Vec3(1, 2, 3), rotation: Vec4(0, 0, 0, 1) }),
        LinearVelocity(Vec3(-4, 2, 6)),
        Vec3.component({ x: 8 }),
    )
    w.runSystem(system(Query(Mut(Transform), LinearVelocity, Vec3.component), rows => {
        for (const [pose, velocity, offset] of rows) {
            pose.translation = Vec3.add(pose.translation, Vec3.scale(velocity, 0.5))
            pose.scale = Vec3.add(offset, { x: 1, y: 1, z: 1 })
        }
    }))
    assert.deepEqual(w.get(id, Transform).translation, Vec3(-1, 3, 6))
    assert.deepEqual(w.get(id, Transform).scale, Vec3(9, 1, 1))
    assert.deepEqual(w.get(id, Transform).rotation, Vec4(0, 0, 0, 1))
    assert.deepEqual(w.get(id, LinearVelocity), Vec3(-4, 2, 6))
    assert.deepEqual(w.get(id, Vec3.component), Vec3(8, 0, 0))
})

test("browser-compiled Blood updates every packed vector width in a World", async t => {
    const compiler = await loadCompiler()
    const w = await createWorld()
    t.after(() => w.close())
    for (const [name, V] of Object.entries(families)) {
        const program = compiler.compile(`
@derive(System)
pub fn double(rows: Query<Mut<${name}>>) {
    rows.each { mut p =>
        p = p.add(p)
    }
}`)
        const kind = name.endsWith("i") ? "i32" : "f32"
        assert.equal(program.columns[0].kind ?? "f32", kind)
        assert.equal(program.columns[0].stride, Number(name[3]) * 4)
        const wrong = families[kind === "i32" ? name.slice(0, -1) : name + "i"]
        assert.throws(() => bloodSystem(program, { [name]: wrong.component }), /Incompatible/)
        const twice = bloodSystem(program, { [name]: V.component })
        const inputs = [V(-3, 5, -6, 9), V(4, 8, 12, 16), V(kind === "i32" ? 0x7fffffff : -0.1, -2, 3, 1)]
        const ids = inputs.map(v => w.spawn(V.component(v)))
        w.runSystem(twice)
        ids.forEach((id, i) => assert.deepEqual(w.get(id, V.component), V.add(inputs[i], inputs[i])))
    }
})
