import { test } from "node:test"
import assert from "node:assert/strict"
import * as THREE from "three"
import {
    App, Changed, ChildOf, Children, Commands, Entity, GlobalTransform, HierarchyPlugin,
    Mut, Parent, Query, Transform, Update, createWorld, getRenderFrame,
    propagateTransforms, system, transformPoint,
} from "hemoglobin-engine"
import { ThreeRenderPlugin, ThreeSync, getThree } from "hemoglobin-engine/three"

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + " != " + b)
async function setup(t) {
    const app = await App.new()
    t.after(() => app.close())
    return app
}

test("relations reject cycles, stale and foreign handles, including in saved spawn bundles", async (t) => {
    const { world: w } = await setup(t)
    const foreign = await createWorld()
    t.after(() => foreign.close())
    const root = w.spawn(), a = w.spawn(ChildOf(root)), b = w.spawn(Parent(root))
    const leaf = w.spawn(ChildOf(a))
    assert.equal(ChildOf, Parent)
    assert.equal(w.setParent(a, root), true)
    assert.deepEqual(w.children(root), [a, b])
    assert.equal(w.get(root, Children).count, 2)
    assert.equal(w.get(leaf, ChildOf).parentIndex, a.index)
    assert.equal(w.setParent(a, a), false)
    assert.equal(w.setParent(root, leaf), false)
    assert.equal(w.insert(a, ChildOf(leaf)), false)
    assert.equal(w.setParent(a, foreign.spawn()), false)
    assert.equal(w.parent(a), root)
    assert.equal(w.parent(root), undefined)
    assert.throws(() => w.children(root).pop(), TypeError)
    assert.throws(() => Mut(ChildOf), TypeError)
    assert.throws(() => Mut(Children), TypeError)
    assert.throws(() => w.insert(a, Children({ count: 10 })), TypeError)
    assert.equal(w.remove(root, Children), undefined)
    assert.equal(w.insert(a, ChildOf(b)), true)
    assert.deepEqual(w.children(root), [b])
    assert.deepEqual(w.children(b), [a])
    const old = ChildOf(b)
    assert.equal(w.despawn(b), true)
    const replacement = w.spawn()
    assert.equal(b.index, replacement.index)
    assert.equal(w.parent(a), undefined)
    assert.equal(w.parent(leaf), a)
    assert.equal(w.get(root, Children), undefined)
    assert.equal(w.insert(a, old), false)
    assert.equal(w.parent(w.spawn(old)), undefined)
    assert.deepEqual(w.children(replacement), [])
    assert.equal(w.remove(leaf, ChildOf).parentIndex, a.index)
    assert.deepEqual(w.children(a), [])
    assert.equal(w.removeParent(leaf), false)
})

test("commands are deferred, run in order and cannot attach to a recycled slot", async (t) => {
    const app = await setup(t), w = app.world
    const root = w.spawn(), a = w.spawn(), b = w.spawn()
    app.addSystem(Update, system(Commands, commands => {
        commands.setParent(a, root)
        commands.removeParent(a)
        commands.insert(a, Parent(b))
        commands.despawn(root)
        commands.spawn(ChildOf(b))
        commands.setParent(a, root)
        assert.equal(w.parent(a), undefined)
    }))
    await app.update()
    assert.equal(w.parent(a), b)
    assert.equal(w.children(b).length, 2)
    assert.equal(w.get(b, Children).count, 2)
    const query = system(Query(Entity, ChildOf), rows => [...rows].map(([e]) => e))
    assert.deepEqual(new Set(w.runSystem(query)), new Set(w.children(b)))
})

test("PostUpdate resolves arbitrary slot order and empty groups without spurious changes", async (t) => {
    const app = await setup(t), w = app.world
    app.add(HierarchyPlugin)
    const leaf = w.spawn(Transform({ x: 1 }))
    const middle = w.spawn(Transform({ x: 1, rz: Math.PI / 2 }))
    const group = w.spawn()
    const root = w.spawn(Transform({ x: 10, rz: Math.PI / 2, sx: 2, sy: 3 }))
    w.setParent(leaf, middle)
    w.setParent(middle, group)
    w.setParent(group, root)
    await app.update()
    const g = w.get(leaf, GlobalTransform)
    near(g.x, 7)
    near(g.y, 2)
    const point = transformPoint(g, { x: 0, y: 1, z: 0 })
    near(point.x, 7)
    near(point.y, 0)
    assert.equal(w.get(group, GlobalTransform), undefined)
    const changed = system(Query(Entity, Changed(GlobalTransform)), rows => [...rows].length)
    assert.equal(w.runSystem(changed), 3)
    await app.update()
    assert.equal(w.runSystem(changed), 0)
    w.remove(middle, Transform)
    await app.update()
    near(w.get(leaf, GlobalTransform).x, 10)
    near(w.get(leaf, GlobalTransform).y, 2)
    assert.equal(w.get(middle, GlobalTransform), undefined)
    assert.equal(w.removeParent(leaf), true)
    w.runSystem(propagateTransforms)
    near(w.get(leaf, GlobalTransform).x, 1)
    near(w.get(leaf, GlobalTransform).y, 0)
})

test("Three.js preserves shear, attached native parents, opt-outs and caller ownership", async (t) => {
    const app = await setup(t), w = app.world
    app.add(HierarchyPlugin)
    app.add(ThreeRenderPlugin({
        renderer: { render: scene => scene.updateMatrixWorld(true), domElement: {} },
        autoResize: false,
    }))
    const backend = getThree(app)
    const root = w.spawn(Transform({ x: 3, sx: 2, sy: 3 }))
    const child = w.spawn(Transform({ x: 4, rz: Math.PI / 4 }), ChildOf(root))
    const nested = w.spawn(Transform({ x: 5 }), ChildOf(root))
    const nativeParent = new THREE.Group()
    const nativeChild = new THREE.Group()
    nativeParent.add(nativeChild)
    backend.attach(nested, nativeChild)
    backend.attach(root, nativeParent)
    const object = backend.attach(child, new THREE.Group())
    await app.update()
    const world = getRenderFrame(app).globalTransforms.get(child)
    near(world.x, 11)
    near(object.matrixWorld.elements[12], 11)
    near(object.matrixWorld.elements[1], 3 * Math.SQRT1_2)
    near(object.matrixWorld.elements[4], -2 * Math.SQRT1_2)
    assert.equal(object.matrixAutoUpdate, false)
    near(nativeChild.matrixWorld.elements[12], 13)
    near(nativeChild.position.x, 5)
    assert.equal(nativeChild.parent, nativeParent)
    object.position.x = 99
    w.insert(child, ThreeSync({ position: false }))
    await app.update()
    near(object.position.x, 99)
    assert.equal(object.matrixAutoUpdate, true)
    w.remove(child, ThreeSync)
    await app.update()
    assert.equal(object.matrixAutoUpdate, false)
    backend.detach(child)
    assert.equal(object.matrixAutoUpdate, true)
})

test("four mill sails remain symmetric through a full rotation of the hub", async (t) => {
    const { world: w } = await setup(t)
    const hub = w.spawn(Transform())
    const sails = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([x, y]) =>
        w.spawn(ChildOf(hub), Transform({ x, y })))
    for (let i = 0; i <= 24; i++) {
        const angle = i * Math.PI / 12
        w.insert(hub, Transform({ rz: angle }))
        w.runSystem(propagateTransforms)
        for (const [index, blade] of sails.entries()) {
            const g = w.get(blade, GlobalTransform)
            near(g.x, Math.cos(angle + index * Math.PI / 2))
            near(g.y, Math.sin(angle + index * Math.PI / 2))
        }
    }
})

test("deep trees resolve iteratively and keep the previous parent on a rejected reparent", async (t) => {
    const { world: w } = await setup(t)
    const root = w.spawn(Transform({ x: 1 }))
    let tip = root
    for (let i = 0; i < 1024; i++) tip = w.spawn(ChildOf(tip), Transform({ x: 1 }))
    assert.equal(w.setParent(root, tip), false)
    w.runSystem(propagateTransforms)
    assert.equal(w.get(tip, GlobalTransform).x, 1025)
})
