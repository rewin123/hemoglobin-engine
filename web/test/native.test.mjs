import { test } from "node:test"
import assert from "node:assert/strict"
import {
    Added,
    Changed,
    Commands,
    DeltaTime,
    Entity,
    LinearRotation,
    LinearVelocity,
    LinearVolcity,
    Mut,
    Query,
    Removed,
    Schedule,
    Transform,
    Without,
    component,
    createWorld,
    f32,
    linearMotion,
    system,
} from "hemoglobin-engine"
import { nudge } from "./native-worker.mjs"
import { Storage } from "../dist/wasm.js"

async function setup(t) {
    const w = await createWorld()
    t.after(() => w.close())
    return w
}
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-5, actual + " != " + expected)

test("typed Blood pools have independent identities, default poses, native movement and change histories", async (t) => {
    const w = await setup(t)
    const Same = component({ x: f32(0), y: f32(0), z: f32(0) })
    const a = w.spawn(
        Transform({ translation: { x: 2 }, scale: { z: 4 } }),
        LinearVelocity({ x: 6 }),
        LinearRotation({ y: Math.PI }),
    )
    const b = w.spawn(Transform({ y: 2 }), LinearRotation({ x: 1 }))
    const c = w.spawn(Transform(), Same({ y: 9 }))
    const d = w.spawn(LinearVelocity({ x: 5 }))
    assert.equal(LinearVelocity, LinearVolcity)
    const start = w.get(c, Transform)
    assert.deepEqual(start.translation, { x: 0, y: 0, z: 0 })
    assert.deepEqual(start.rotation, { x: 0, y: 0, z: 0, w: 1 })
    assert.deepEqual(start.scale, { x: 1, y: 1, z: 1 })
    assert.throws(() => {
        start.translation.y = 22
    }, TypeError)
    const changed = system(Query(Entity, Changed(Transform)), (rows) => Array.from(rows, ([e]) => e))
    assert.deepEqual(w.runSystem(changed), [a, b, c])
    assert.throws(() => w.runSystem(linearMotion), /DeltaTime/)
    w.insertResource(DeltaTime())
    w.runSystem(linearMotion)
    assert.deepEqual(w.runSystem(changed), [])
    w.insertResource(DeltaTime({ seconds: 0.5 }))
    // These traps also catch a regression to per-row JS execution of the native system.
    const noBatch = () => assert.fail("unexpected dynamic payload or JS query")
    const read = t.mock.method(Storage.prototype, "read", noBatch)
    const write = t.mock.method(Storage.prototype, "write", noBatch)
    const select = t.mock.method(Storage.prototype, "select", noBatch)
    w.runSystem(linearMotion)
    select.mock.restore()
    read.mock.restore()
    write.mock.restore()
    const m = w.get(a, Transform)
    assert.equal(m.translation.x, 5)
    assert.equal(m.sz, 4)
    close(m.rotation.w, Math.SQRT1_2)
    close(m.rotation.y, Math.SQRT1_2)
    close(w.get(b, Transform).rx, 0.5)
    assert.deepEqual(w.get(c, Transform), start)
    assert.equal(w.get(d, Transform), undefined)
    assert.deepEqual(w.runSystem(changed), [a, b])
    assert.deepEqual(w.runSystem(changed), [])
    const fresh = system(Query(Entity, Added(LinearVelocity)), (rows) => Array.from(rows, ([e]) => e))
    w.clearTrackers()
    w.insert(a, LinearVelocity({ z: 1 }))
    assert.deepEqual(w.runSystem(fresh), [])
    const removed = system(Query(Entity, Removed(LinearVelocity), Without(LinearVelocity)), (rows) =>
        Array.from(rows, ([e]) => e),
    )
    assert.equal(w.remove(a, LinearVelocity).z, 1)
    assert.deepEqual(w.runSystem(removed), [a])
    w.insert(a, LinearVelocity())
    assert.deepEqual(w.runSystem(fresh), [a])
})

test("JS native rows share edits across queries, roll back on failure and detach on exit", async (t) => {
    const w = await setup(t)
    const Tag = component({ k: f32 })
    const a = w.spawn(Transform({ rx: 0.1, ry: -0.2, rz: 0.3 }), Tag({ k: 1 }))
    const old = w.get(a, Transform)
    close(old.rx, 0.1)
    close(old.ry, -0.2)
    close(old.rz, 0.3)
    const change = system(Query(Entity, Changed(Transform)), (rows) => [...rows].length)
    w.clearTrackers()
    for (const field of ["x", "k"]) {
        const edit = system(Query(Mut(Transform), Mut(Tag)), (rows) => {
            const [[pose, tag]] = rows
            pose.translation.x = 30
            tag.k = 2
            if (field === "k") tag.k = Infinity
            else pose.x = NaN
        })
        assert.throws(() => w.runSystem(edit), /f32/)
        assert.deepEqual(w.get(a, Transform), old)
        assert.equal(w.get(a, Tag).k, 1)
        assert.equal(w.runSystem(change), 0)
    }
    const detached = w.runSystem(
        system(Query(Transform), Query(Mut(Transform)), (read, write) => {
            const [[snap]] = read
            const [[t]] = write
            t.translation.y = 3
            t.rotation = { x: 0, y: 0, z: 0, w: 1 }
            t.scale.x = 2
            assert.equal(snap.y, 0)
            assert.equal(w.get(a, Transform).translation.y, 3)
            assert.equal([...read][0][0].y, 3)
            assert.equal([...write][0][0], t)
            return t
        }),
    )
    detached.y++
    assert.equal(w.get(a, Transform).y, 3)
    assert.equal(w.get(a, Transform).sx, 2)
    assert.equal(w.runSystem(change), 1)
    assert.throws(() => w.insert(a, Transform({ rotation: { x: 0, y: 0, z: 0, w: 0 } })), /quaternion/)
})

test("mixed pools survive sparse swaps, recycled slots, WASM growth and partial query iteration", async (t) => {
    const w = await setup(t)
    const Big = component(Object.fromEntries(Array.from({ length: 40 }, (_, i) => ["n" + i, f32(0)])))
    const ids = Array.from({ length: 2000 }, (_, x) => w.spawn(Transform({ x }), LinearVelocity({ x: 1 }), Big()))
    for (let i = 0; i < ids.length; i += 3) w.remove(ids[i], Transform)
    w.despawn(ids[1])
    const replacement = w.spawn(LinearRotation({ y: 1 }))
    assert.equal(replacement.index, ids[1].index)
    assert.equal(w.get(replacement, Transform), undefined)
    assert.equal(w.get(replacement, LinearVelocity), undefined)
    assert.equal(w.get(ids[1], LinearRotation), undefined)
    w.clearTrackers()
    w.runSystem(
        system(Query(Mut(Transform), LinearVelocity, Big), (rows) => {
            let count = 0
            for (const [t, v] of rows) {
                t.x += v.x
                if (++count === 40) break
            }
        }),
    )
    const edited = w.runSystem(system(Query(Entity, Transform, Changed(Transform)), (rows) => [...rows]))
    assert.equal(edited.length, 40)
    for (const [e, t] of edited) assert.equal(t.x, e.index + 1)
    assert.equal(w.get(ids[1999], Transform).x, 1999)
})

test("deferred spawns, worker snapshots and Blood jobs see the same components in order", async (t) => {
    const w = await setup(t)
    w.insertResource(DeltaTime({ seconds: 0.25 }))
    const setupScene = system(Commands, (commands) => {
        commands.spawn(Transform(), LinearVelocity({ y: 8 }))
    })
    const after = system(Query(Transform), (rows) => {
        assert.equal([...rows][0][0].translation.y, 10)
    })
    await new Schedule()
        .add(after.after(linearMotion))
        .add(linearMotion.after(nudge))
        .add(nudge.after(setupScene))
        .add(setupScene)
        .run(w)
    assert.throws(() => linearMotion.inWorker(import.meta.url, "x"), /owning thread/)
})
