import * as T from "three"
import { penguin, shadowMaterial } from "./models.js"
import { paint, random } from "./scenery.js"

function carve(side) {
    const geometry = new T.PlaneGeometry(1, 1, 1, 64)
    geometry.rotateX(-Math.PI / 2)
    for (let i = 0; i <= 64; i++) {
        const s = i / 64,
            z = -7 + s * 7
        const x = side * 0.51 + Math.sin(s * 5.2) * 0.94 * (1 - s)
        for (let e = 0; e < 2; e++) geometry.attributes.position.setXYZ(i * 2 + e, x + (e - 0.5) * 0.24, 0.017, z)
    }
    const texture = paint(64, 8, (ctx) => {
        const grad = ctx.createLinearGradient(0, 0, 64, 0)
        ;["#ffffff00", "#ffffff", "#67afe1", "#92c9ff", "#ffffffcc", "#ffffff00"].forEach((c, i) =>
            grad.addColorStop(i / 5, c),
        )
        ctx.fillStyle = grad
        ctx.fillRect(0, 0, 64, 8)
    })
    return new T.Mesh(
        geometry,
        new T.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, side: T.DoubleSide }),
    )
}

export function intro(scene) {
    const group = new T.Group()
    scene.add(group)
    const shade = shadowMaterial()
    const friends = [
        [0, 0, 1, "scarf", 0xff2333],
        [-2.92, -1.5, 0.67, "hat", 0xffad00],
        [2.97, -1.42, 0.61, "cap", 0x09d6ae],
        [-5.91, -4.91, 0.355, "scarf", 0x8841f8],
        [6.15, -5.62, 0.39, "hat", 0xff5175],
    ].map(([x, z, size, hat, color], i) => {
        const bird = penguin(hat, color)
        const track = new T.Group()
        track.add(carve(-1), carve(1))
        const shadow = new T.Mesh(new T.PlaneGeometry(3.35, 4.7), shade)
        shadow.rotation.x = -Math.PI / 2
        group.add(bird.root, shadow, track)
        return { bird, x, z, size, i, shadow, track }
    })
    const rand = random(721)
    const flakes = Array.from({ length: 390 }, (_, i) => ({
        x: rand() * 2 - 1,
        y: rand(),
        z: rand(),
        r: rand(),
        spray: i < 270,
    }))
    const snow = new T.InstancedMesh(
        new T.IcosahedronGeometry(1, 0),
        new T.MeshBasicMaterial({ color: 0xffffff }),
        flakes.length,
    )
    snow.frustumCulled = false
    group.add(snow)
    const dummy = new T.Object3D()
    function update(camera, t, w) {
        const portrait = Math.min(1, Math.max(0, (1.24 - w) / 0.78))
        const spread = Math.min(1, w * 1.17)
        const scale = 1 - portrait * 0.26
        camera.fov = 39 + portrait * 5
        camera.position.set(0, 3.45, 9.8)
        camera.rotation.set(-0.208 - 0.006 * portrait, 0, 0)
        for (const { bird, x, z, size, i, shadow, track } of friends) {
            const s = size * scale * (i ? 1 - portrait * 0.19 : 1)
            bird.root.visible = shadow.visible = track.visible = !(i > 2 && w < 1.46)
            const a = x * spread + Math.sin(t * 1.6 + i * 7) * 0.043
            const d = z + (i ? -portrait * 2.4 + -0.33 * Math.sin(t * 1.8 + i * 3) : 0)
            bird.root.position.set(a, 0.025 + (i ? portrait * 0.4 : 0) + 0.036 * Math.cos(t * 4 + i), d)
            bird.root.scale.setScalar(s)
            bird.root.rotation.set(
                0.016,
                i ? -0.17 * Math.sign(x) : -0.22 + 0.032 * Math.sin(t * 2),
                i ? Math.sign(x) * 0.22 : -0.126 + 0.034 * Math.cos(t * 2),
            )
            bird.animate(t, -0.28, false, i)
            shadow.position.set(a + 0.07, 0.027, d)
            shadow.scale.setScalar(s)
            track.position.set(a, 0, d)
            track.scale.set(s, 1, (d + 7) / 7)
        }
        let i = 0
        for (const f of flakes) {
            if (f.spray) {
                const u = (f.z + t * (0.7 + f.r * 0.5)) % 1
                const dir = f.x > 0 ? 1 : -1
                dummy.position.set(
                    (0.75 + u * (1 + Math.abs(f.x) * 2.5)) * dir * scale,
                    0.06 + 4 * u * (1 - u) * f.y ** 2 * 1.29 * scale,
                    -u * f.r * 3 + 0.42,
                )
                dummy.scale.setScalar((0.032 + f.r ** 4 * 0.101) * (1 - u) * scale)
            } else {
                dummy.position.set(f.x * 9, 8 - ((f.y + t * 0.068) % 1) * 10, 4 - f.z * 15)
                dummy.scale.setScalar(0.011 + 0.031 * f.r * f.r)
            }
            dummy.updateMatrix()
            snow.setMatrixAt(i++, dummy.matrix)
        }
        snow.instanceMatrix.needsUpdate = true
        camera.updateProjectionMatrix()
    }
    return { group, update }
}
