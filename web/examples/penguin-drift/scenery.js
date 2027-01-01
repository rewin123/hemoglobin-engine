import * as T from "three"
import { bake, piece, oval, block } from "./models.js"
import { bend, clamp, FINISH } from "./game.js"

export function random(seed) {
    return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}

export function paint(width, height, draw) {
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    draw(canvas.getContext("2d"), width, height)
    const texture = new T.CanvasTexture(canvas)
    texture.colorSpace = T.SRGBColorSpace
    return texture
}

function backdrop(ctx, w, h) {
    const rand = random(132)
    const poly = (fill, ...points) => {
        ctx.beginPath()
        for (const [x, y] of points) ctx.lineTo(x, y)
        ctx.closePath()
        ctx.fillStyle = fill
        ctx.fill()
    }
    function gradient(y, y2, ...colors) {
        const g = ctx.createLinearGradient(0, y, 0, y2)
        colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c))
        return g
    }
    ctx.fillStyle = gradient(0, 480, "#258ee8", "#55c7fb", "#bdf8ff", "#fff9dc")
    ctx.fillRect(0, 0, w, h)
    // Clouds build up along the horizon.
    for (let i = 0; i < 38; i++) {
        const x = rand() * w,
            y = 100 + rand() * 238,
            r = rand() * 58 + 10
        ctx.fillStyle = "rgba(255,255,255," + (0.3 + rand() * 0.48) + ")"
        ctx.beginPath()
        for (let j = 0; j < 7; j++) {
            const size = r * (0.14 + rand() * 0.7)
            ctx.ellipse(x + r * j * 0.64, y, size * 1.6, size * (j == 0 || j == 6 ? 0.3 : 1), 0, 0, Math.PI * 2)
        }
        ctx.fill()
    }
    function peak(x, y, r, base, shade, sun, ice) {
        const ridge = [
            [x - r, base],
            [x - r * 0.64, y + (base - y) * 0.57],
            [x - r * 0.53, y + (base - y) * 0.49],
            [x - r * 0.44, y + (base - y) * 0.47],
            [x - r * 0.235, y + (base - y) * 0.18],
            [x - r * 0.159, y + (base - y) * 0.16],
            [x, y],
            [x + r * 0.211, y + (base - y) * 0.17],
            [x + r * 0.26, y + (base - y) * 0.28],
            [x + r * 0.42, y + (base - y) * 0.43],
            [x + r * 0.56, y + (base - y) * 0.49],
            [x + r, base],
        ]
        const v = base - y
        const split = [
            [x, y],
            [x + r * 0.032, y + 0.24 * v],
            [x - r * 0.082, y + 0.39 * v],
            [x + r * 0.085, y + 0.59 * v],
            [x - r * 0.13, y + 0.88 * v],
            [x - r * 0.2, base],
        ]
        poly(ice, ...ridge)
        poly(shade, ...ridge.slice(6), ...split.slice().reverse())
        poly(
            sun,
            ...ridge.slice(0, 7),
            [x - r * 0.23, y + 0.35 * v],
            [x - r * 0.41, y + 0.47 * v],
            [x - r * 0.55, y + 0.74 * v],
            [x - r * 0.65, y + 0.7 * v],
        )
        poly(
            "#ffffffdf",
            ...ridge.slice(1, 7),
            [x - r * 0.23, y + 0.33 * v],
            [x - r * 0.186, y + 0.31 * v],
            [x - r * 0.33, y + 0.63 * v],
            [x - r * 0.31, y + 0.39 * v],
            [x - r * 0.5, y + 0.66 * v],
            [x - r * 0.46, y + 0.53 * v],
        )
        poly(
            ice,
            ...ridge.slice(6, 11),
            [x + r * 0.28, y + 0.412 * v],
            [x + r * 0.32, y + 0.49 * v],
            [x + r * 0.12, y + 0.28 * v],
            [x + r * 0.062, y + 0.285 * v],
        )
        for (let j = 0; j < 8; j++) {
            const q = rand() * 0.48 + 0.02
            poly(
                j % 3 === 0 ? "#3a70c652" : "#c7eeff70",
                [x + r * q, y + v * (q + 0.12)],
                [x + r * (q + 0.09), y + v * (q + 0.34)],
                [x + r * (q + 0.245), y + v * (q + 0.43)],
            )
        }
    }
    for (let i = -1; i <= 13; i++) peak(i * 188, 247 + rand() * 118, 245, 467, "#83c6ee", "#e7fcff", "#c7efff")
    for (const [x, y, r] of [
        [710, 309, 340],
        [1570, 251, 370],
        [360, 182, 373],
        [1815, 128, 426],
        [-55, 96, 432],
        [2222, 205, 444],
        [1260, 319, 314],
    ]) {
        peak(x, y, r, 471, gradient(y, 470, "#5e93dd", "#7eb8ed", "#b7e5ff"), "#fcfeff", "#bde9ff")
    }
    ctx.fillStyle = gradient(340, 461, "#e5faff00", "#d9fbffdd")
    ctx.fillRect(0, 340, w, 122)
    ctx.fillStyle = gradient(456, 820, "#55cfed", "#1db8e4", "#0294d3")
    ctx.fillRect(0, 456, w, h - 456)
    for (let i = 0; i < 260; i++) {
        const x = rand() * w,
            y = 458 + rand() * 215
        poly(i % 2 ? "#affcff9c" : "#f2ffff55", [x, y], [x + rand() * 126, y], [x + 15, y + rand() * 4])
    }
    for (let i = 0; i < 20; i++) {
        const x = rand() * w,
            y = 458 + rand() * 64,
            r = 16 + rand() * 92
        poly("#39a4d5", [x - r, y], [x + r, y], [x, y + 10])
        poly("#b3eeff", [x - r, y], [x - r * 0.66, y - r * 0.255], [x + r * 0.54, y - r * 0.35], [x + r, y - 3])
        poly(
            "#ffffff",
            [x - r, y - 3],
            [x - r * 0.6, y - r * 0.31],
            [x + r * 0.5, y - r * 0.42],
            [x + r, y - 5],
            [x + r * 0.27, y - r * 0.24],
        )
    }
}

function ice(ctx, w, h) {
    const rand = random(900)
    ctx.fillStyle = "#a5e3fc"
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 420; i++) {
        const x = rand() * w,
            y = rand() * h,
            length = rand() ** 3 * 626 + 26
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x + rand() * 32, y + length * 0.44)
        ctx.lineTo(x + rand() * 8, y + length)
        ctx.fillStyle = i % 3 ? "#dffaff49" : "#55b6ef37"
        ctx.fill()
    }
    for (let i = 0; i < 4500; i++) {
        const x = rand() * w,
            y = rand() * h
        ctx.fillStyle = i % 3 ? "#fff9" : "#62b9e890"
        ctx.beginPath()
        ctx.ellipse(x, y, rand() * 3, rand() * 5, 0, 0, Math.PI * 2)
        ctx.fill()
    }
    for (let side of [-1, 1]) {
        for (let i = 0; i < 6; i++) {
            ctx.beginPath()
            ctx.moveTo(w / 2 + side * w, 0)
            for (let j = 0; j <= 128; j++) {
                const v = j / 128
                const edge = 0.34 + 0.02 * i + 0.018 * Math.sin(v * 6.28 * 4 + i) + 0.022 * Math.cos(v * 6.28 * 2.0)
                ctx.lineTo((0.5 + side * edge) * w, v * h)
            }
            ctx.lineTo(w / 2 + side * w, h)
            ctx.fillStyle = ["#ecfcff40", "#ddfaffaa", "#ecfcffba", "#ffffff", "#caeaff", "#eaf8ff"][i]
            ctx.fill()
        }
    }
}

function pine() {
    const tree = new T.Group()
    block(tree, 0x534475, 0, 0.36, 0, 0.3, 0.85, 0.29)
    for (let i = 0; i < 3; i++) {
        const r = 1 - 0.18 * i,
            y = 0.96 + i * 0.67
        piece(tree, new T.ConeGeometry(1, 1, 8), 0x187599, 0, y, 0, r, 1.24, r)
        piece(tree, new T.ConeGeometry(1, 1, 8), 0xedfaff, 0, y + 0.24, 0, r * 0.974, 1.38, r * 0.974)
    }
    return bake(tree)
}

const peakMat = () => new T.MeshLambertMaterial({ vertexColors: true })
function flag() {
    const pole = new T.Group()
    block(pole, 0x244364, 0, 1.19, 0, 0.073, 2.38, 0.073)
    oval(pole, 0xffd12e, 0, 2.44, 0, 0.107, 0.107, 0.107)
    const cloth = new T.BufferGeometry()
    cloth.setAttribute("position", new T.Float32BufferAttribute([0, 2.32, 0, 0, 1.55, 0, 1.28, 2.04, 0], 3))
    cloth.computeVertexNormals()
    piece(pole, cloth, 0xff323d, 0, 0, 0, 1, 1, 1)
    return bake(pole)
}

export function lights(scene) {
    const sky = new T.HemisphereLight(0xfffaff, 0xb1d1ff, 2.1)
    const sun = new T.DirectionalLight(0xffefd7, 2.16)
    sun.position.set(-5, 9, 5)
    const rim = new T.DirectionalLight(0xc9f7ff, 2.34)
    rim.position.set(1, 4, -6)
    scene.add(sky, sun, rim)
}

export function mountain(scene) {
    const sky = paint(2304, 1152, backdrop)
    scene.background = sky
    scene.fog = new T.FogExp2(0xc4edff, 0.017)
    const ground = new T.Group()
    scene.add(ground)
    const frost = paint(1024, 2048, ice)
    frost.wrapT = T.RepeatWrapping
    frost.anisotropy = 4
    const count = 82
    const mesh = new T.PlaneGeometry(1, 1, 1, count)
    mesh.rotateX(-Math.PI / 2)
    const ribbon = new T.Mesh(mesh, new T.MeshBasicMaterial({ map: frost, side: T.DoubleSide }))
    ribbon.frustumCulled = false
    ground.add(ribbon)
    const trees = new T.InstancedMesh(pine(), peakMat(), 128)
    const snow = new T.InstancedMesh(
        new T.IcosahedronGeometry(1, 1),
        new T.MeshLambertMaterial({ color: 0xe9f7ff, flatShading: true }),
        166,
    )
    const flags = new T.InstancedMesh(
        flag(),
        new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
        36,
    )
    const objects = [trees, snow, flags]
    const dummy = new T.Object3D()
    function add(mesh, x, y, z, s, h = s, d = s, a = 0) {
        dummy.position.set(x, y, z)
        dummy.rotation.set(0, a, 0)
        dummy.scale.set(s, h, d)
        dummy.updateMatrix()
        mesh.setMatrixAt(mesh.count++, dummy.matrix)
    }
    for (const obj of objects) {
        obj.frustumCulled = false
        ground.add(obj)
    }
    const rand = random(822),
        samples = Array.from({ length: 4096 }, () => rand())
    const sea = new T.Mesh(new T.PlaneGeometry(600, 600), new T.MeshBasicMaterial({ color: 0x21c8e5 }))
    sea.rotation.x = -Math.PI / 2
    sea.position.y = -4.5
    scene.add(sea)
    return (menu, distance, camera) => {
        const aspect = camera.aspect
        const width = menu ? Math.min(7.7, aspect * 5.3 + 0.68) : 11
        const far = menu ? 7.2 : Math.min(134, FINISH - distance)
        const near = menu ? -10 : -55
        sky.repeat.x = Math.min(1, 0.54 + aspect * 0.29)
        sky.offset.x = (1 - sky.repeat.x) * 0.5
        // Keep the painted mountain base at the far edge of the ocean as the camera tilts.
        const tilt = -camera.rotation.x - Math.atan2(camera.position.y + 4.5, 300 + camera.position.z)
        const horizon = clamp(0.5 - (0.5 * Math.tan(tilt)) / Math.tan((camera.fov * Math.PI) / 360), 0.001, 0.4)
        sky.repeat.y = menu ? 1 : Math.min(2.4, 0.375 / horizon)
        sky.offset.y = menu ? 0 : 0.612 - sky.repeat.y * (1 - horizon)
        scene.fog.density = menu ? 0.027 : 0.016
        sea.visible = !menu
        const mid = menu ? 0 : bend(distance)
        for (let j = 0; j <= count; j++) {
            const v = j / count,
                s = far + (near - far) * v
            const x = menu ? 0 : bend(distance + s) - mid
            for (let i = 0; i < 2; i++) {
                const index = j * 2 + i
                mesh.attributes.position.setXYZ(index, x + (i ? 1 : -1) * width, 0, -s)
                mesh.attributes.uv.setXY(index, i, ((distance % 44) + s) / (menu ? 25 : 44))
            }
        }
        mesh.attributes.position.needsUpdate = mesh.attributes.uv.needsUpdate = true
        for (const obj of objects) obj.count = 0
        if (menu) {
            for (const side of [-1, 1]) {
                for (let i = 0; i < 13; i++) {
                    const z = -8 + i * 0.64
                    const x = (width * (1.015 + samples[i] * 0.05) + Math.sin(z) * 0.28 + 0.07) * side
                    add(snow, x, -0.16, z, 1.1 + samples[i], 0.44 + samples[30 + i] * 0.46, 1.6)
                    if (i % 4 === 0)
                        add(
                            trees,
                            x + 0.2 * side,
                            0.02,
                            z,
                            Math.min(1, aspect * 0.93) * (0.66 + samples[64 + i + (side + 1) * 20] * 0.87),
                        )
                }
                const f = Math.min(1, aspect * 1.66)
                add(flags, side * width * (aspect < 0.75 ? 0.6 : 0.74), 0, -1.7, f, f, f, side === 1 ? 0 : Math.PI)
                if (aspect > 1) add(flags, side * width * 0.7, 0, -6, 0.76, 0.76, 0.76, side === 1 ? 0 : Math.PI)
            }
        } else {
            for (let i = Math.floor((distance - 30) / 3); i * 3 <= Math.min(distance + 130, FINISH); i++) {
                const s = i * 3,
                    z = distance - s,
                    center = bend(s) - mid
                for (const side of [-1, 1]) {
                    const k = 300 + i * 5 + side * 90,
                        v = samples[k]
                    const x = center + side * (12 + v * 0.65)
                    add(snow, x, -0.27, z, 2.3, 0.99 + samples[k + 2], 2.96)
                    if (v > 0.41) add(trees, x, 0.19, z, 0.92 + samples[k + 1] * 1.77)
                    if (i % 5 === 0) add(flags, center + side * 9.7, 0, z, 1.2, 1.2, 1.2, side > 0 ? 0 : Math.PI)
                }
            }
        }
        for (const obj of objects) obj.instanceMatrix.needsUpdate = true
    }
}
