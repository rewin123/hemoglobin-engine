import * as T from "three"
import { bend, capacity, clamp, course, FINISH } from "./game.js"
import { bake, block, penguin, shadowMaterial, tiny } from "./models.js"
import { paint, random } from "./scenery.js"

function batch(parent, geometry, material, count) {
    const mesh = new T.InstancedMesh(geometry, material, count)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled = false
    parent.add(mesh)
    const tmp = new T.Object3D()
    function add(x, y, z, scale, turn = 0, tilt = 0, roll = 0, h = scale, d = scale, color) {
        tmp.position.set(x, y, z)
        tmp.scale.set(scale, h, d)
        tmp.rotation.set(tilt, turn, roll, "YXZ")
        tmp.updateMatrix()
        if (color) mesh.setColorAt(mesh.count, color)
        mesh.setMatrixAt(mesh.count++, tmp.matrix)
    }
    return {
        add,
        reset() {
            mesh.count = 0
            mesh.instanceMatrix.needsUpdate = true
            if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
        },
    }
}

function object(scene, type) {
    const group = new T.Group()
    if (type === "barrier") {
        for (const x of [-2, 2]) {
            block(group, 0x263954, x, 0.71, 0, 0.24, 1.42, 0.25)
            block(group, 0xffcf18, x, 1.45, 0, 0.28, 0.19, 0.28)
        }
        block(group, 0x9b1d3d, 0, 0.83, 0, 4.62, 0.92, 0.35)
        block(group, 0xff1d28, 0, 0.87, 0.1, 4.65, 0.84, 0.35)
        for (let i = -3; i <= 3; i++)
            block(group, 0xfff6cf, i * 0.614, 0.88, 0.29, 0.269, 0.84, 0.05).rotation.z = -0.42
    } else if (type === "ramp") {
        const surface = new T.Group()
        group.add(surface)
        surface.rotation.x = 0.232
        surface.position.y = 0.47
        block(surface, 0x1465be, 0, -0.11, 0, 4.96, 0.21, 4.45)
        block(surface, 0xffa711, 0, 0, 0, 4.67, 0.09, 4.37)
        for (const side of [-1, 1]) {
            block(surface, 0x58fbff, side * 2.35, 0.04, 0, 0.14, 0.08, 4.42)
            for (let i = -1; i <= 1; i++)
                block(surface, 0xffffff, 0.82 * side, 0.07, i * 1.27, 1.96, 0.04, 0.48).rotation.y = -side * 0.43
        }
    } else {
        for (const side of [-1, 1]) {
            block(group, 0x124783, side * 9.3, 4, 0, 0.24, 8, 0.35)
            block(group, 0xffc312, side * 9.3, 8.15, 0, 0.54, 0.42, 0.54)
        }
        for (let i = 0; i < 32; i++)
            for (let j = 0; j < 2; j++)
                block(
                    group,
                    (i + j) % 2 ? 0x153864 : 0xffffff,
                    (i - 15.5) * 0.58,
                    7.63 - j * 0.58,
                    0,
                    0.58,
                    0.58,
                    0.14,
                )
    }
    const mesh = new T.Mesh(bake(group), new T.MeshLambertMaterial({ vertexColors: true }))
    scene.add(mesh)
    return mesh
}

function badge(count) {
    const map = paint(240, 144, (ctx) => {
        ctx.fillStyle = "#067467"
        ctx.beginPath()
        ctx.roundRect(2, 7, 236, 117, 54)
        ctx.fill()
        ctx.fillStyle = "white"
        ctx.beginPath()
        ctx.roundRect(2, 0, 236, 114, 52)
        ctx.fill()
        ctx.beginPath()
        ctx.moveTo(92, 105)
        ctx.lineTo(120, 140)
        ctx.lineTo(148, 105)
        ctx.fill()
        const g = ctx.createLinearGradient(0, 0, 0, 107)
        g.addColorStop(0, "#39e792")
        g.addColorStop(1, "#02a36f")
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.roundRect(10, 8, 220, 97, 46)
        ctx.fill()
        ctx.fillStyle = "white"
        ctx.font = "900 87px Nunito, sans-serif"
        ctx.textAlign = "center"
        ctx.fillText("+" + count, 120, 86)
    })
    return new T.Sprite(new T.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false }))
}

// Two ribbons follow actual positions on the ice, breaking at jumps.
function skiMarks(group) {
    const count = 82
    const history = []
    const strips = [-1, 1].map((side) => {
        const geo = new T.PlaneGeometry(1, 1, 1, count)
        const mesh = new T.Mesh(
            geo,
            new T.MeshBasicMaterial({
                color: side > 0 ? 0xf9ffff : 0xe9fdff,
                transparent: true,
                opacity: 0.83,
                side: T.DoubleSide,
                depthWrite: false,
            }),
        )
        mesh.frustumCulled = false
        group.add(mesh)
        return geo.attributes.position
    })
    return (run, mid) => {
        if (history[0]?.s > run.distance) history.length = 0
        if (!history.length || run.distance - history[0].s > 0.215) {
            history.unshift({ x: mid + run.x, s: run.distance, air: run.height > 0.1 })
            if (history.length > count + 1) history.pop()
        }
        strips.forEach((v, i) => {
            for (let j = 0; j <= count; j++) {
                const p = history[Math.min(history.length - 1, j)]
                const half = p.air || p.s > FINISH ? 0 : 0.092 * (1 - j / count)
                const x = p.x - mid + (i ? 1 : -1) * 0.39
                v.setXYZ(j * 2, x - half, 0.036, run.distance - p.s)
                v.setXYZ(j * 2 + 1, x + half, 0.036, run.distance - p.s)
            }
            v.needsUpdate = true
        })
    }
}

function ocean(group) {
    const rand = random(483)
    const floes = new T.Group()
    group.add(floes)
    const bergs = batch(
        floes,
        new T.DodecahedronGeometry(1, 0),
        new T.MeshLambertMaterial({ color: 0xcaf4ff, flatShading: true }),
        96,
    )
    const ice = Array.from({ length: 96 }, (_, i) => [
        (i % 2 ? 1 : -1) * (25 + rand() * 70),
        rand() * 165,
        1 + rand() * 7,
        1 + rand() * 5,
        3 + rand() * 6,
    ])
    const foam = batch(
        floes,
        new T.PlaneGeometry(1, 1),
        new T.MeshBasicMaterial({ color: 0xbeffff, transparent: true, opacity: 0.64 }),
        220,
    )
    const patches = Array.from({ length: 220 }, () => [rand() * 130 - 65, rand() * 92, rand() * 4])
    return (run, mid) => {
        floes.position.set(-mid, 0, 0)
        bergs.reset()
        foam.reset()
        for (const [x, s, w, h, d] of ice) bergs.add(x, -4.75, ((s + run.distance) % 165) - 128, w, 0, 0, 0, h, d)
        for (const [x, s, n] of patches)
            foam.add(
                x,
                -4.455,
                ((s + run.distance) % 92) - 63,
                n + 0.54 * Math.sin(run.time * 2 + x),
                0,
                -Math.PI / 2,
                0,
                0.145,
                1,
            )
    }
}

export function piste(scene) {
    const group = new T.Group()
    scene.add(group)
    const hero = penguin()
    group.add(hero.root)
    const matte = (color) => new T.MeshLambertMaterial({ color })
    const birds = batch(group, tiny(), new T.MeshLambertMaterial({ vertexColors: true }), capacity + 128)
    const caps = batch(group, new T.SphereGeometry(1, 7, 4), matte(0xffffff), capacity)
    const colors = [0xff4444, 0xffbc00, 0x04d8a1, 0x8c4ee1].map((hex) => new T.Color(hex))
    const shade = batch(group, new T.PlaneGeometry(1, 1), shadowMaterial(), capacity + 180)
    const dust = batch(group, new T.IcosahedronGeometry(1, 0), new T.MeshBasicMaterial({ color: 0xfcffff }), 520)
    const bricks = batch(group, new T.BoxGeometry(1, 1, 1), matte(0xdff6ff), 120)
    const objects = course.map((item) => {
        if (item.kind === "fort") return null
        const obj = item.kind === "group" ? badge(item.count) : object(group, item.kind)
        group.add(obj)
        return obj
    })
    const line = object(group, "finish")
    const marks = skiMarks(group),
        water = ocean(group)
    const rand = random(90),
        seeds = Array.from({ length: 1024 }, () => rand())
    const pointer = new T.Mesh(new T.ConeGeometry(0.31, 0.44, 4), new T.MeshBasicMaterial({ color: 0xffb500 }))
    pointer.rotation.x = Math.PI
    group.add(pointer)
    let zoom = 0
    function update(camera, run, rows, obstacles, dt) {
        const d = run.distance,
            mid = bend(d),
            t = run.time
        const end = Math.max(0, d - FINISH),
            narrow = clamp(1.43 - camera.aspect, 0, 1.1)
        if (d < 1) zoom = 0
        zoom += (Math.sqrt(run.flock - 1) - zoom) * (1 - Math.exp(-dt * 2.6))
        const size = Math.min(1, zoom / 22)
        // Ease the camera back as the flock grows, keeping an aiming lane in front.
        camera.fov = 55 + narrow * 16
        const z = 10.4 + size * 19 + 8 * narrow + end * 0.67
        const y = 6.9 + size * 12 + 5.25 * narrow + run.height * 0.36
        camera.position.set(run.x * (0.52 + narrow * 0.29), y, z)
        camera.rotation.set(
            -0.365 - size * 0.264 - 0.038 * narrow + 0.055 * clamp(end / 31, 0, 1),
            0,
            -run.vx * 0.0032,
        )
        camera.updateProjectionMatrix()
        for (const b of [birds, shade, dust, bricks, caps]) b.reset()
        water(run, mid)
        marks(run, mid)
        const shadow = (x, z, r) => shade.add(x, 0.028, z, r * 1.85, 0, -Math.PI / 2, 0, r * 2.54, r)
        line.position.set(bend(FINISH) - mid, 0, d - FINISH)
        line.visible = d > FINISH - 120 && d < FINISH + 3
        function spray(x, z, clock, amount, height, base = 0) {
            for (let i = 0; i < amount; i++) {
                const v = (seeds[i] + clock) % 1,
                    a = i * 2.4,
                    r = v * height
                dust.add(
                    x + Math.cos(a) * r,
                    base + v * (1 - v) * height * (1 + 4 * seeds[2 * i + 1]),
                    z + Math.sin(a) * r,
                    (0.025 + 0.154 * seeds[3 * i]) * (1 - v),
                )
            }
        }
        const plunge = (a) => Math.max(0, a) * 0.29 - Math.max(0, a) ** 2 * 0.022
        const lift = end ? plunge(end) : run.height
        const roll = run.stun > 0 ? (2 * Math.PI * run.stun) / 0.52 : 0
        hero.root.position.set(run.x, lift + 0.028, 0)
        hero.root.rotation.set(
            0.04 + roll + (end ? 0.058 * end : run.vy * 0.012),
            Math.PI - run.vx * 0.028,
            run.vx * 0.019,
        )
        hero.root.scale.setScalar(0.85 + size * 0.23)
        hero.animate(t, run.vx * 0.05, lift > 0.01)
        hero.root.visible = lift > -5.9
        pointer.visible = d < FINISH && run.flock > 4
        pointer.position.set(run.x, lift + 2.85 + 0.17 * Math.sin(t * 5) + size * 0.62, 0)
        pointer.scale.setScalar(1 + size * 0.8)
        if (!end) shadow(run.x, 0, 1.25)
        if (lift < 0.18 && !end) spray(run.x, 0.75, t * 2, 62, 1.52)
        if (end > 19 && end < 31) spray(run.x, 3, t * 1.8, 100, 4, -4.55)
        for (const [b] of rows) {
            const s = d - b.lag,
                x = b.x + bend(s) - mid
            const dive = Math.max(0, s - FINISH)
            const variation = seeds[b.id]
            const air = dive
                ? plunge(dive * (0.82 + variation * 0.29)) + Math.sin(dive * 0.12) * variation * 2
                : Math.max(0, run.height - (run.vy * b.lag) / run.speed - 10 * (b.lag / run.speed) ** 2)
            const jump = b.hop > 0 ? Math.sin(b.hop * 4.25) * 0.99 : 0
            if (air < -5.2) continue
            const angle = run.stun
                ? roll * (1 + (b.id % 3) * 0.2)
                : dive
                  ? dive * (0.095 + variation * 0.25)
                  : jump * 0.48
            const scale = 0.375 + variation * 0.057
            const px = x + dive * (seeds[b.id + 253] - 0.5) * 0.8
            const y = air + jump + 0.06 + 0.068 * Math.sin(t * 9 + b.id)
            const turn = Math.PI - b.vx * 0.05 + 0.14 * Math.sin(b.id + t * 3.4)
            birds.add(px, y, b.lag, scale, turn, angle, 0.12 * Math.sin(t * 6 + b.id) + dive * variation * 0.1)
            if (b.id % 5 === 1 && !dive && Math.abs(angle) < 0.2)
                caps.add(
                    px + 0.56 * scale * Math.sin(turn),
                    y + 1.48 * scale,
                    b.lag + 0.56 * scale * Math.cos(turn),
                    scale * 0.64,
                    turn,
                    0,
                    0,
                    scale * 0.43,
                    scale * 0.62,
                    colors[b.id % 4],
                )
            if (s < FINISH) shadow(x, b.lag, 0.47)
            else if (s - FINISH > 18 && b.id % 8 === 0) spray(px, b.lag, t * 1.5, 4, 2, -4.45)
        }
        for (const [gate] of obstacles) {
            const spec = course[gate.index],
                obj = objects[gate.index]
            const x = spec.x + bend(spec.s) - mid,
                z = d - spec.s - (spec.kind === "fort" ? 1.5 : 0)
            const age = t - gate.at
            if (obj) obj.visible = false
            if (z < -95 || z > 32) continue
            if (spec.kind === "group") {
                if (gate.passed || z < -52) continue
                obj.visible = true
                obj.material.opacity = clamp((52 + z) / 14, 0, 1)
                obj.position.set(x, 2.55 + 0.18 * Math.cos(t * 3 + gate.index) - z * 0.035, z)
                const w = (2.88 - z * 0.04) * (1 + size * 0.49)
                obj.scale.set(w, w * 0.6, 1)
                for (let j = 0; j < Math.min(spec.count, 11); j++) {
                    const px = x + ((j % 5) - 2) * 0.82,
                        pz = z - Math.floor(j / 5) * 0.85
                    birds.add(
                        px,
                        0.09 + 0.14 * Math.sin(t * 3.4 + j) ** 2,
                        pz,
                        0.52,
                        Math.sin(j) * 0.25,
                        0,
                        0.13 * Math.sin(t * 3 + j),
                    )
                    shadow(px, pz, 0.58)
                }
            } else if (spec.kind === "fort") {
                if (gate.hit && age > 1.16) continue
                for (let j = 0; j < 16; j++)
                    for (let i = 0; i < 4; i++) {
                        if (i === 3 && j > 1 && j < 14 && j % 2) continue
                        const b = j * 4 + i,
                            a = gate.hit ? age : 0
                        const side = j < 8 ? -1 : 1,
                            vx = side * (9 + seeds[70 + b] * 11)
                        const h = 0.433 + i * 0.83 + a * (6 + seeds[280 + b] * 12) - a * a * 14
                        bricks.add(
                            x + (j - 7.5) * 1.23 + a * vx,
                            h,
                            z - a * seeds[190 + b] * 18,
                            1.19,
                            b * a,
                            b * 0.28 * a,
                            side * a * 6,
                            0.79,
                            0.93,
                        )
                    }
                if (gate.hit) spray(x, z, t * 1.54, 92, 5.2)
            } else {
                obj.visible = true
                obj.position.set(x, 0, z)
                if (spec.kind === "barrier" && gate.hit) {
                    obj.visible = false
                    if (age < 0.7) {
                        spray(x, z, t * 1.6, 72, 3.8)
                        for (let i = 0; i < 5; i++)
                            birds.add(
                                x + (i - 2) * age * 5,
                                age * (13 + i - 15 * age),
                                z - age * i,
                                0.49,
                                i,
                                age * 10,
                                i * age * 4,
                            )
                    }
                }
            }
        }
    }
    return { group, update }
}
