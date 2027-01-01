import { App, Camera, Entity, Light, LightKind, Query, Render, Transform, component, f32, system } from "hemoglobin-engine"
import { THREE, ThreeRenderPlugin, ThreeSync, getThree, getThreeSystems } from "hemoglobin-engine/three"

// Run in a browser with a CSS-sized canvas.
const canvas = document.querySelector("canvas")!
const app = await App.new()
app.add(ThreeRenderPlugin({ canvas }))

const three = getThree(app)
const { transforms } = getThreeSystems(app)
three.scene.background = new THREE.Color(0x17152d)

const Spin = component({ speed: f32 })
const player = app.world.spawn(Transform(), Spin({ speed: 0.8 }), ThreeSync({ rotation: false }))
const geometry = new THREE.TorusKnotGeometry(0.7, 0.22, 128, 24)
const material = new THREE.MeshStandardMaterial({ color: 0xff894b, roughness: 0.35 })
three.attach(player, new THREE.Mesh(geometry, material))
app.world.spawn(Camera(), Transform({ z: 4 }))
app.world.spawn(Light({ kind: LightKind.Point, intensity: 80 }), Transform({ x: 2, y: 3, z: 3 }))

app.addSystem(Render, system(Query(Entity, Spin), rows => {
    for (const [entity, spin] of rows) {
        const object = three.getObject(entity)
        if (object) object.rotation.y = performance.now() * 0.001 * spin.speed
    }
}).after(transforms))

three.onDispose(() => {
    geometry.dispose()
    material.dispose()
})
let id = 0
async function animate() {
    await app.update()
    id = requestAnimationFrame(animate)
}
await animate()
window.addEventListener("pagehide", event => {
    if (!event.persisted) {
        cancelAnimationFrame(id)
        app.close()
    }
})
