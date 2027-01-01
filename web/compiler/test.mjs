import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { CompileError, createCompiler, loadCompiler } from "./index.js"

const bytes = readFileSync(new URL("./compiler.wasm", import.meta.url))
const cc = await loadCompiler()
const fly = `@derive(System)
pub fn fly(birds: Query<(Mut<Transform>, LinearVelocity)>, dt: f32) {
    birds.each { mut p, v =>
        p.translation.x += v.x * dt * 1.0
        p.translation.y += v.y * dt
        p.translation.z += v.z * dt
    }
}`
const travel = `@derive(System)
pub fn travel(rows: Query<(Mut<Walker>, Move)>, dt: f32) {
    rows.each { mut p, v => p.x += v.x * dt * 1.5; p.y += v.y * dt * 2.0 }
}`
const options = { components: { Walker: ["x", "y"], Move: ["x", "y"] } }

test("the compiler is standalone and the generated module imports only game memory", async () => {
    const module = new WebAssembly.Module(bytes)
    assert.deepEqual(WebAssembly.Module.imports(module), [])
    for (const compiler of [createCompiler(bytes), createCompiler(module), await loadCompiler(bytes)]) {
        const pr = compiler.compile(fly)
        assert.equal(pr.name, "fly")
        assert.deepEqual(pr.params, ["dt"])
        assert.deepEqual(pr.columns, [
            { type: "Transform", write: true, fields: ["x","y","z","qx","qy","qz","qw","sx","sy","sz"], stride: 40 },
            { type: "LinearVelocity", write: false, fields: ["x","y","z"], stride: 12 },
        ])
        assert.ok(WebAssembly.validate(pr.bytes))
        assert.deepEqual(WebAssembly.Module.imports(pr.module), [{ module: "env", name: "memory", kind: "memory" }])
        assert.deepEqual(WebAssembly.Module.exports(pr.module), [{ name: "run", kind: "function" }])
    }
})

test("100,000 matching rows retain positions across an invalid edit and a hot swap", () => {
    const n = 100_000
    const start = 16
    const speed = start + n * 40
    const memory = new WebAssembly.Memory({ initial: Math.ceil((speed + n * 12 + 16) / 65536) })
    const t = new Float32Array(memory.buffer, start, n * 10)
    const v = new Float32Array(memory.buffer, speed, n * 3)
    const f = new Float32Array(memory.buffer)
    f.fill(-1)
    for (let i = 0; i < n; ++i) v.set([i, -2, 3], 3 * i)
    const slow = cc.compile(fly)
    const run = slow.instantiate(memory)
    run(0, start, speed, 1)
    assert.equal(t[1], -1)
    run(n, start, speed, 0.25)
    assert.throws(() => cc.compile(fly.replace("v.x", "v.u")), CompileError)
    run(n, start, speed, 0.25)
    const fast = cc.compile(fly.replace("1.0", "2.0"))
    assert.notDeepEqual(fast.bytes, slow.bytes)
    fast.instantiate(memory)(n, start, speed, 0.25)
    for (let i = 0; i < n; ++i) {
        assert.equal(t[i * 10], i - 1)
        assert.equal(t[i * 10 + 1], -2.5)
        assert.equal(t[i * 10 + 2], 1.25)
        assert.equal(t[i * 10 + 3], -1)
        assert.equal(t[i * 10 + 9], -1)
        assert.equal(v[i * 3], i)
    }
    assert.equal(f[start / 4 - 1], -1)
    assert.equal(f[speed / 4 + n * 3], -1)
})

test("inline components, host schemas and matching duplicates have the same ABI", () => {
    const structs = `namespace game
@derive(Copy, Component) struct Walker { x: f32, y: f32 }
@derive(Component) struct Move { x: f32, y: f32 }
`
    const pr = cc.compile(travel, options)
    assert.deepEqual(cc.compile(structs + travel).bytes, pr.bytes)
    assert.deepEqual(cc.compile(structs + travel, options).bytes, pr.bytes)
    assert.throws(() => cc.compile(structs.replace("x: f32", "z: f32") + travel, options), /schema mismatch/)
    assert.throws(() => cc.compile(structs.replace("x: f32", "x: i32") + travel), /plain f32/)
    assert.throws(() => cc.compile(travel, { components: { Move: ["x", "x"] } }), TypeError)
    const memory = new WebAssembly.Memory({ initial: 1 })
    const f = new Float32Array(memory.buffer)
    f.set([5, 6, 7, 8, 2, 3, 4, 5])
    pr.instantiate(memory)(2, 0, 16, 0.5)
    assert.deepEqual([...f.slice(0, 8)], [6.5, 9, 10, 13, 2, 3, 4, 5])
})

test("two independent Query parameters work on different row counts in body order", () => {
    const source = `@derive(hb.System)
pub fn tick(pos: hb.SystemQuery<(hb.Mut<hb.Transform>, hb.LinearVelocity)>,
            rot: Query<(Mut<Transform>, LinearRotation)>, dt: f32, time: f32) {
    pos.each { mut p, v => p.translation.z += v.z * dt }
    rot.each { mut p, r => p.rotation.w = r.x * dt + time; p.scale.x = p.z }
}`
    assert.throws(() => cc.compile(source), /compileQueries/)
    assert.throws(() => cc.compileQueries(source.replace("pos.each", "rot.each")), /declared query/)
    assert.equal(cc.compileQueries(fly).length, 1)
    const [pos, rot] = cc.compileQueries(source)
    assert.deepEqual(pos.params, ["dt", "time"])
    assert.deepEqual(rot.params, pos.params)
    assert.deepEqual(pos.columns.map(c => c.type), ["Transform", "LinearVelocity"])
    assert.deepEqual(rot.columns.map(c => c.type), ["Transform", "LinearRotation"])
    const memory = new WebAssembly.Memory({ initial: 1 })
    const f = new Float32Array(memory.buffer)
    f.set([1, 2, 3, 4, 5, 6, 7, 8, 9], 20)
    pos.instantiate(memory)(2, 0, 80, 0.5, 4)
    rot.instantiate(memory)(1, 0, 104, 0.5, 4)
    assert.deepEqual([f[2], f[6], f[7], f[12], f[16]], [1.5, 7.5, 1.5, 3, 0])
})

test("conditionals, mutable locals and float methods lower to f32 operations", () => {
    const pr = cc.compile(`@derive(System)
pub fn tick(q: Query<Mut<Transform>>, dt: f32) {
    q.each { mut p =>
        let k: f32 = (p.x * p.x).sqrt().clamp(0.5, 4.0)
        k *= -dt
        if k >= -1.0 && p.x < 0 {
            p.y = k.abs().ceil()
        } else {
            p.y = k.min(-1.0).max(-3.0).floor()
        }
        p.z = if p.y < 0 { p.y / 2.0f32 } else { 1_000.0 }
    }
}`)
    const memory = new WebAssembly.Memory({ initial: 1 })
    const f = new Float32Array(memory.buffer)
    f[0] = -0.2
    f[10] = 10
    pr.instantiate(memory)(2, 0, 0.5)
    assert.deepEqual([f[1], f[2], f[11], f[12]], [1, 1000, -2, -1])
})

test("wide components and long argument lists use variable-length immediates", () => {
    const fields = Array.from({ length: 33 }, (_, i) => "f" + i)
    const params = Array.from({ length: 130 }, (_, i) => "p" + i + ": f32")
    const pr = cc.compile(`@derive(System)
pub fn wide(q: Query<(A, Mut<Wide>, B, Mut<C>)>, ${params.join(", ")}) {
    q.each { a, mut w, b, mut c =>
        w.f32 = a.x + b.x * p129
        c.x += w.f32
    }
}`, { components: { A: ["x"], B: ["x"], C: ["x"], Wide: fields } })
    const memory = new WebAssembly.Memory({ initial: 1 })
    const f = new Float32Array(memory.buffer)
    f.set([1, 2, 3, 4])
    pr.instantiate(memory)(2, 0, 24, 8, 16, ...params.map((_, i) => i))
    assert.deepEqual([f[4], f[5], f[38], f[71]], [388, 518, 388, 518])
})

test("invalid pointers and parameters fail before the first store", () => {
    const memory = new WebAssembly.Memory({ initial: 1 })
    const run = cc.compile(fly).instantiate(memory)
    const f = new Float32Array(memory.buffer)
    f.fill(1)
    for (const args of [[-1,0,40,1], [1,1,40,1], [1,0,36,1], [1,0,65528,1], [2,0,40,1], [1,0,-1,1]]) {
        assert.throws(() => run(...args), RangeError)
    }
    for (const args of [[1,0,40], [1,0,40,Infinity], [1,0,40,1e100], [1,0,40,"1"]]) {
        assert.throws(() => run(...args), TypeError)
    }
    assert.ok(f.every(x => x === 1))
    memory.grow(1)
    run(1, 0, 40, 1)
    assert.equal(new Float32Array(memory.buffer)[0], 2)
})

test("diagnostics report UTF-16 and UTF-8 offsets and the next compilation succeeds", () => {
    const bad = "// 🐧\n" + fly.replace("v.x", "v.bad")
    assert.throws(() => cc.compile(bad), e => {
        assert.ok(e instanceof CompileError)
        assert.match(e.message, /Unknown field/)
        assert.equal(e.offset, bad.indexOf("v.bad"))
        assert.equal(e.byteOffset, Buffer.byteLength(bad.slice(0, e.offset)))
        assert.equal(e.line, 5)
        assert.equal(e.column, bad.split("\n")[4].indexOf("v.bad") + 1)
        return true
    })
    for (const source of [
        fly.replace("@derive(System)", ""), fly.replace("v.x * dt", "v.x *"),
        fly.replace("mut p, v", "p, v"), fly.replace("mut p, v", "mut p, mut v"),
        fly.replace("p.translation.x", "v.x"), fly.replace("LinearVelocity", "Transform"),
        fly.replace("LinearVelocity", "Missing"), fly.replace("1.0", "dt.bad()"),
        fly.replace("1.0", "host.call(1.0)"), fly.replace("1.0", "1.0f64"),
        fly.replace("dt: f32", "dt: u32"), fly + "\n" + fly,
    ]) assert.throws(() => cc.compile(source), CompileError)
    assert.throws(() => cc.compile("x".repeat(16385)), RangeError)
    assert.equal(cc.compile(fly).name, "fly")
})

function vector(type, statement) {
    return cc.compile(`@derive(System)
pub fn step(rows: Query<Mut<${type}>>) {
    rows.each { mut p => ${statement} }
}`)
}

test("SIMD128 uses exact packed row sizes for six types, including the last bytes of memory", () => {
    for (const type of ["Vec2", "Vec3", "Vec4", "Vec2i", "Vec3i", "Vec4i"]) {
        const integer = type.endsWith("i")
        const lanes = Number(type[3])
        const pr = vector(type, "p += p")
        assert.equal(pr.columns[0].stride, 4 * lanes)
        assert.equal(pr.columns[0].kind, integer ? "i32" : undefined)
        // fd ae 01 = i32x4.add, fd e4 01 = f32x4.add
        assert.ok(Buffer.from(pr.bytes).includes(Buffer.from([0xfd, integer ? 0xae : 0xe4, 1])))
        const memory = new WebAssembly.Memory({ initial: 1 })
        const values = integer ? new Int32Array(memory.buffer) : new Float32Array(memory.buffer)
        const before = values.length - lanes * 2 - 1
        values[before] = 42
        const input = Array.from({ length: lanes * 2 }, (_, i) => i + 1)
        if (integer) input[0] = 2147483647
        values.set(input, before + 1)
        pr.instantiate(memory)(2, (before + 1) * 4)
        assert.equal(values[before], 42)
        assert.deepEqual([...values.slice(before + 1)], input.map(x => integer ? Math.imul(x, 2) : x * 2))
    }
})

test("Vector constructors, lanes, locals and method chains use typed SIMD", () => {
    for (const type of ["Vec2", "Vec3", "Vec4", "Vec2i", "Vec3i", "Vec4i"]) {
        const memory = new WebAssembly.Memory({ initial: 1 })
        const f = type.endsWith("i") ? new Int32Array(memory.buffer) : new Float32Array(memory.buffer)
        const lanes = Number(type[3])
        const args = [1, 2, 3, 4].slice(0, lanes)
        const pr = vector(type, `
            let a: ${type} = ${type}.new(${args.join(", ")})
            a.x += a.y
            let b = ${type} { y: 1 }
            p = a.add(b).sub(b).mul(a).scale(-2)
            p.x = p.dot(a)
        `)
        pr.instantiate(memory)(1, 0)
        args[0] += args[1]
        const expected = args.map(x => -2 * x * x)
        expected[0] = expected.reduce((sum, x, i) => sum + x * args[i], 0)
        assert.deepEqual([...f.slice(0, lanes)], expected)
    }
    const memory = new WebAssembly.Memory({ initial: 1 })
    const integers = new Int32Array(memory.buffer)
    vector("Vec2i", "p = Vec2i.new(-2147483648, 2147483647)").instantiate(memory)(1, 0)
    assert.deepEqual([...integers.slice(0, 2)], [-2147483648, 2147483647])
})

test("both float and integer cross products have the right handedness", () => {
    for (const type of ["Vec3", "Vec3i"]) {
        const memory = new WebAssembly.Memory({ initial: 1 })
        const f = type.endsWith("i") ? new Int32Array(memory.buffer) : new Float32Array(memory.buffer)
        f.set([1, 2, 3])
        const pr = vector(type, `p = p.cross(${type}.new(4, 5, 6))`)
        pr.instantiate(memory)(1, 0)
        assert.deepEqual([...f.slice(0, 3)], [-3, 6, -3])
    }
})

test("Transform fields compose with velocity and no adjacent lane is overwritten", () => {
    const source = `@derive(System)
pub fn fly(rows: Query<(Mut<Transform>, LinearVelocity)>, dt: f32) {
    rows.each { mut p, v =>
        p.translation += v * dt
        p.scale = p.translation.add(v.scale(dt))
        p.rotation = Vec4.new(v.length(), v.length_squared(), p.scale.x, v.dot(v))
    }
}`
    const memory = new WebAssembly.Memory({ initial: 1 })
    const f = new Float32Array(memory.buffer)
    f.set([3, 4, 0], 0)
    cc.compile(source).instantiate(memory)(1, 65536 - 40, 0, 0.5)
    assert.deepEqual([...f.slice(-10)], [1.5, 2, 0, 5, 25, 3, 25, 3, 4, 0])
    const divide = vector("Vec2", "p = p.div(p); p.x = p.dot(p)")
    divide.instantiate(memory)(1, 0)
    assert.deepEqual([...f.slice(0, 2)], [2, 1])
})

test("custom integer components enforce lane type and count", () => {
    const src = `@derive(Component) struct Grid { x: i32, y: i32 }
@derive(System) fn advance(q: Query<Mut<Grid>>) { q.each { mut p => p *= 4 } }`
    const pr = cc.compile(src, { components: { Grid: { kind: "i32", fields: ["x", "y"] } } })
    assert.equal(pr.columns[0].kind, "i32")
    assert.throws(() => cc.compile(src, { components: { Grid: ["x", "y"] } }), /schema mismatch/)
    for (const [type, expr] of [
        ["Vec2i", "p /= 3"], ["Vec2i", "p = p.scale(1.5)"], ["Vec3i", "p += Vec3.new(1, 2, 3)"],
        ["Vec3", "p = p.dot(p)"], ["Vec4", "p = p.cross(p)"], ["Vec2", "p = Vec3.new(1, 2, 3)"],
        ["Vec3", "p = Vec3.new(1, 2)"], ["Vec3", "p = Vec3 { w: 0 }"], ["Vec3i", "p.x = 2147483648"],
    ]) assert.throws(() => vector(type, expr), CompileError)
})

test("horizontal sums exclude unused lanes and preserve negative zero", () => {
    const memory = new WebAssembly.Memory({ initial: 1 })
    const f = new Float32Array(memory.buffer)
    f.set([-0, -0, 123])
    vector("Vec2", "p.x = p.dot(Vec2.new(1, 1))").instantiate(memory)(1, 0)
    assert.ok(Object.is(f[0], -0))
    assert.equal(f[2], 123)
})
