import { test } from "node:test"
import assert from "node:assert/strict"
import * as T from "three"
import {
    App,
    DeltaTime,
    LinearRotation,
    LinearVelocity,
    Update,
    linearMotion,
    getRenderFrame,
    Last,
    Render,
    Transform,
    Visibility,
    Camera,
    Light,
    LightKind,
    Material,
    Mesh,
    Mut,
    Query,
    system,
    getRenderBackend,
    setRenderBackend,
    component,
} from "hemoglobin-engine"
import { THREE, ThreeRenderPlugin, getThree, getThreeSystems, ThreeSync, ThreeBackend } from "hemoglobin-engine/three"

// Run real Three.js scenes in Node. Only the final GL device is substituted.
async function setup(t, options = {}) {
    const app = await App.new()
    t.after(() => app.close())
    const calls = []
    const renderer = {
        domElement: { clientWidth: 800, clientHeight: 400 },
        setPixelRatio(ratio) {
            calls.push(ratio)
        },
        setSize(w, h) {
            calls.push([w, h])
        },
        render(scene, camera) {
            calls.push([scene, camera])
        },
        dispose() {
            assert.fail("Injected renderer is borrowed")
        },
    }
    app.add(ThreeRenderPlugin({ renderer, ...options }))
    return { app, renderer, calls, three: getThree(app) }
}

test("native objects, per-entity overrides, custom ECS system and custom draw coexist", async (t) => {
    const scene = new T.Scene(),
        camera = new T.OrthographicCamera()
    const { app, renderer, three, calls } = await setup(t, { scene, camera })
    assert.equal(three.THREE, T)
    assert.equal(three.renderer, renderer)
    assert.equal(three.scene, scene)
    const free = new THREE.Group()
    scene.add(free)
    const Spin = component({ angle: "f32" })
    const e = app.world.spawn(
        Transform({ x: 1, rz: 1, sx: 2 }),
        ThreeSync({ rotation: false }),
        Spin({ angle: 0.25 }),
        Visibility({ visible: false }),
    )
    const object = three.attach(e, new T.Group())
    object.rotation.z = 0.5
    app.addSystem(
        Last,
        system(Query(Mut(Transform)), (rows) => {
            for (const [transform] of rows) transform.x += 1
        }),
    )
    const { transforms } = getThreeSystems(app)
    app.addSystem(
        Render,
        system(Query(Spin), (rows) => {
            for (const [spin] of rows) object.rotation.z += spin.angle
            assert.equal(object.position.x, 2)
        }).after(transforms),
    )
    let drawn = 0
    three.draw = async (context, frame) => {
        assert.equal(context, three)
        assert.equal(frame.index, 0)
        assert.equal(context.camera, camera)
        assert.equal(object.visible, false)
        assert.equal(object.rotation.z, 0.75)
        assert.equal(object.scale.x, 2)
        assert.equal(free.parent, scene)
        await Promise.resolve()
        drawn++
    }
    await app.update()
    assert.equal(drawn, 1)
    assert.equal(calls.length, 0)
    app.close()
    assert.equal(free.parent, scene)
    assert.equal(object.parent, null)
})

test("ready camera, light, resize, mesh factory and cleanup follow the live ECS", async (t) => {
    const instances = [],
        removed = []
    const { app, three, calls } = await setup(t, {
        createObject(e, mesh, material) {
            instances.push([mesh, material])
            return new T.Group()
        },
        releaseObject(object, entity) {
            removed.push(entity)
        },
        autoResize: true,
        pixelRatio: 1.5,
    })
    const original = three.camera
    const a = app.world.spawn(Camera({ fov: 40 }))
    const b = app.world.spawn(Camera({ priority: 1 }), Transform({ z: 7 }))
    const bulb = app.world.spawn(Light({ kind: LightKind.Spot, color: 0xff0000, intensity: 10 }))
    const item = app.world.spawn(Mesh({ id: 8 }), Material({ id: 1 }))
    await app.run()
    assert.ok(three.getObject(bulb) instanceof T.SpotLight)
    assert.equal(three.getObject(bulb).intensity, 10)
    assert.equal(three.camera, three.getObject(b))
    assert.equal(three.camera.position.z, 7)
    assert.equal(three.camera.aspect, 2)
    assert.deepEqual(calls.slice(0, 2), [1.5, [800, 400]])
    const old = three.getObject(item)
    app.world.clearTrackers()
    await app.update()
    assert.equal(calls.length, 4)
    assert.equal(three.getObject(item), old)
    app.world.insert(item, Material({ id: 2 }))
    app.world.insert(bulb, Light({ kind: LightKind.Directional }))
    app.world.remove(b, Camera)
    await app.update()
    assert.equal(three.camera.fov, 40)
    assert.ok(three.getObject(bulb) instanceof T.DirectionalLight)
    assert.equal(old.parent, null)
    assert.deepEqual(instances, [
        [8, 1],
        [8, 2],
    ])
    app.world.remove(item, Mesh)
    app.world.despawn(a)
    app.world.despawn(bulb)
    await app.update()
    assert.equal(three.camera, original)
    assert.equal(three.scene.children.length, 0)
    assert.equal(removed.length, 6)
})

test("disable individual systems, detach reused slots, swap the backend between frames", async (t) => {
    const { app, three } = await setup(t, { systems: { transforms: false, cameras: false } })
    const e = app.world.spawn(Transform({ x: 9 }), Visibility({ visible: false }))
    const native = three.attach(e, new T.Group())
    await app.update()
    assert.equal(native.position.x, 0)
    assert.equal(native.visible, false)
    app.world.despawn(e)
    const replacement = app.world.spawn(Transform({ x: 17 }))
    assert.equal(e.index, replacement.index)
    await app.update()
    assert.equal(native.parent, null)
    let disposed = 0
    three.onDispose(() => disposed++)
    const output = {
        render(frame) {
            assert.equal(frame.transforms.get(replacement).x, 17)
            assert.equal(frame.index, 2)
            assert.throws(() => setRenderBackend(app, undefined), /between frames/)
        },
        dispose() {
            disposed++
        },
    }
    setRenderBackend(app, output)
    assert.equal(disposed, 1)
    assert.equal(getRenderBackend(app), output)
    assert.throws(() => getThree(app), /No Three/)
    await app.update()
    setRenderBackend(app, new ThreeBackend({ renderer: three.renderer }))
    assert.equal(disposed, 2)
    await app.update()
})

test("teardown drains plugin cleanup even after an error", async () => {
    const app = await App.new()
    const events = []
    app.onClose(() => events.push(1))
    app.onClose(() => {
        throw new Error("test cleanup")
    })
    app.onClose(() => events.push(2))
    assert.throws(() => app.close(), AggregateError)
    app.close()
    assert.deepEqual(events, [2, 1])
})

test("replace a single system and reuse native geometry and materials by ID", async (t) => {
    const geometry = new T.BoxGeometry()
    const material = new T.MeshBasicMaterial()
    let released = 0
    geometry.addEventListener("dispose", () => released++)
    const transforms = system(() => {
        three.getObject(e).position.set(1, 2, 3)
    })
    const { app, three } = await setup(t, { systems: { transforms } })
    three.geometries.set(2, geometry)
    three.materials.set(0, material)
    const e = app.world.spawn(Mesh({ id: 2 }), Transform(), Visibility({ visible: false }))
    await app.update()
    const mesh = three.getObject(e)
    assert.equal(mesh.geometry, geometry)
    assert.equal(mesh.material, material)
    assert.equal(mesh.visible, false)
    assert.deepEqual(mesh.position.toArray(), [1, 2, 3])
    const replacement = new T.MeshNormalMaterial()
    three.materials.set(0, replacement)
    await app.update()
    assert.equal(three.getObject(e).material, replacement)
    assert.equal(mesh.parent, null)
    app.close()
    replacement.dispose()
    assert.equal(released, 0)
    geometry.dispose()
    material.dispose()
})

test("native quaternion motion reaches attached Three.js objects and snapshots stay stable", async (t) => {
    const { app, three } = await setup(t)
    const e = app.world.spawn(Transform({ sx: 3 }), LinearVelocity({ y: 5 }), LinearRotation({ y: Math.PI }))
    const obj = three.attach(e, new T.Object3D())
    app.addResource(DeltaTime({ seconds: 0.5 }))
    app.addSystem(Update, linearMotion)
    await app.update()
    const saved = getRenderFrame(app).transforms.get(e)
    assert.equal(obj.position.y, 2.5)
    assert.equal(obj.scale.x, 3)
    assert.ok(Math.abs(obj.quaternion.y - Math.SQRT1_2) < 1e-5)
    await app.update()
    assert.equal(obj.position.y, 5)
    assert.equal(saved.translation.y, 2.5)
})
