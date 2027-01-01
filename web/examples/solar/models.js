import * as T from "three"

function mesh(group, geometry, material, x = 0, y = 0, z = 0) {
    const obj = new T.Mesh(geometry, material)
    obj.position.set(x, y, z)
    group.add(obj)
    return obj
}
const solid = (color) => new T.MeshStandardMaterial({ color, roughness: 0.48, metalness: 0.16, side: T.DoubleSide })
const neon = (color) => new T.MeshBasicMaterial({ color, side: T.DoubleSide })
const box = new T.BoxGeometry()
function block(group, mat, x, y, z, w, h, d) {
    const part = mesh(group, box, mat, x, y, z)
    part.scale.set(w, h, d)
    return part
}

function haloTexture() {
    const canvas = document.createElement("canvas")
    canvas.width = canvas.height = 128
    const ctx = canvas.getContext("2d")
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    gradient.addColorStop(0, "#fff")
    gradient.addColorStop(0.24, "#ffffff82")
    gradient.addColorStop(0.65, "#ffffff1d")
    gradient.addColorStop(1, "#ffffff00")
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 128, 128)
    return new T.CanvasTexture(canvas)
}
const halo = haloTexture()
function glow(parent, color, x, y, z, width, height) {
    const sprite = new T.Sprite(
        new T.SpriteMaterial({
            map: halo,
            color,
            blending: T.AdditiveBlending,
            transparent: true,
            depthWrite: false,
        }),
    )
    sprite.position.set(x, y, z)
    sprite.scale.set(width, height, 1)
    parent.add(sprite)
    return sprite
}
function shadow(group, w, d, y) {
    const mat = new T.MeshBasicMaterial({
        map: halo,
        color: 0x050419,
        transparent: true,
        opacity: 0.98,
        depthWrite: false,
    })
    mesh(group, new T.PlaneGeometry(w, d), mat, 0, y, 0).rotation.x = -Math.PI / 2
}

// Tapered cross sections (z, center height, half-width, height).
function hull(group, sections, material, x = 0) {
    const data = [],
        faces = []
    for (const [z, y, w, h] of sections) {
        const first = data.length / 3
        for (const [dx, dy] of [
            [-1, 0],
            [-0.56, 0.94],
            [0.56, 0.94],
            [1, 0],
            [0.7, -0.63],
            [-0.7, -0.63],
        ])
            data.push(dx * w, y + dy * h, z)
        if (first)
            for (let j = 0; j < 6; j++) {
                const a = first + j,
                    b = first + ((j + 1) % 6)
                faces.push(a - 6, b - 6, b, b, a, a - 6)
            }
    }
    const last = data.length / 3 - 6
    for (let i = 1; i < 5; i++) faces.push(0, i, i + 1, last, last + i + 1, last + i)
    const geo = new T.BufferGeometry()
    geo.setAttribute("position", new T.Float32BufferAttribute(data, 3))
    geo.setIndex(faces)
    const flat = geo.toNonIndexed()
    flat.computeVertexNormals()
    return mesh(group, flat, material, x)
}
export function ship() {
    const group = new T.Group()
    const white = solid(0xe4f1ff),
        coral = solid(0xff4526),
        grey = solid(0x474071),
        blue = solid(0x232446)
    const glass = new T.MeshStandardMaterial({
        color: 0x123467,
        emissive: 0x062442,
        roughness: 0.16,
        metalness: 0.36,
        side: T.DoubleSide,
    })
    const bright = neon(0xbfffff),
        strip = neon(0x10dbff)
    shadow(group, 6.6, 6, -0.966)
    hull(
        group,
        [
            [-2.15, 0, 0.07, 0.07],
            [-0.53, 0.1, 0.64, 0.27],
            [0.84, 0.12, 0.58, 0.24],
            [1.43, 0.07, 0.38, 0.14],
        ],
        white,
    )
    hull(
        group,
        [
            [-1.28, 0.22, 0.07, 0.08],
            [-0.2, 0.36, 0.4, 0.32],
            [0.55, 0.33, 0.32, 0.24],
            [0.79, 0.31, 0.2, 0.05],
        ],
        glass,
    )
    hull(
        group,
        [
            [0.68, 0.22, 0.44, 0.17],
            [1.35, 0.17, 0.33, 0.19],
            [1.55, 0.1, 0.26, 0.12],
        ],
        blue,
    )
    for (const sign of [-1, 1]) {
        const wing = new T.Group()
        wing.position.set(0.9 * sign, -0.05, 0.48)
        wing.rotation.y = -0.53 * sign
        // Swept white lifting surface, leading edge and control panel.
        block(wing, white, 0, 0, 0, 2.1, 0.132, 1.08)
        block(wing, coral, 0.7 * sign, 0.072, 0, 0.22, 0.027, 1.07)
        block(wing, grey, 0, -0.047, 0.54, 1.76, 0.11, 0.21)
        block(wing, strip, 0, -0.038, 0.655, 1.56, 0.054, 0.03)
        group.add(wing)
        const x = sign * 1.01
        hull(
            group,
            [
                [-1.13, 0.05, 0.06, 0.12],
                [-0.15, 0.06, 0.33, 0.29],
                [1.29, 0.08, 0.36, 0.35],
                [1.64, 0.08, 0.25, 0.23],
            ],
            blue,
            x,
        )
        hull(
            group,
            [
                [-1.28, 0.07, 0.04, 0.05],
                [-0.25, 0.25, 0.245, 0.21],
                [1.03, 0.28, 0.31, 0.22],
                [1.32, 0.2, 0.26, 0.11],
            ],
            white,
            x,
        )
        hull(
            group,
            [
                [-0.87, 0.21, 0.045, 0.02],
                [-0.15, 0.459, 0.084, 0.013],
                [1.07, 0.49, 0.11, 0.02],
                [1.29, 0.33, 0.096, 0.012],
            ],
            coral,
            x,
        )
        const fin = hull(
            group,
            [
                [0.06, 0.08, 0.065, 0.09],
                [1.1, 0.44, 0.074, 0.5],
                [1.42, 0.5, 0.05, 0.48],
            ],
            coral,
            sign * 1.54,
        )
        fin.geometry.translate(0, -0.2, 0)
        fin.rotation.z = -sign * 0.27
        const tip = block(group, bright, sign * 1.78, 0.76, 1.27, 0.09, 0.04, 0.43)
        tip.rotation.y = sign * 0.06
        for (const [radius, depth, z, mat] of [
            [0.263, 0.29, 1.56, grey],
            [0.217, 0.1, 1.74, strip],
            [0.157, 0.13, 1.77, bright],
        ]) {
            const nozzle = mesh(group, new T.CylinderGeometry(radius, radius, depth, 10), mat, x, 0.095, z)
            nozzle.rotation.x = Math.PI / 2
        }
        glow(group, 0x24cdff, x, 0.09, 1.91, 1.55, 1.55)
        const flame = mesh(
            group,
            new T.ConeGeometry(0.15, 1.58, 10),
            new T.MeshBasicMaterial({
                color: 0x3fdbff,
                transparent: true,
                opacity: 0.8,
                depthWrite: false,
                blending: T.AdditiveBlending,
            }),
            x,
            0.09,
            2.61,
        )
        flame.rotation.x = Math.PI / 2
        flame.name = "jet"
        glow(group, 0x039dff, x, 0.09, 2.4, 0.74, 1.66)
        glow(group, 0x84faff, x, 0.09, 2, 0.56, 0.63)
        for (let i = 0; i < 3; i++) block(group, strip, sign * 0.515, 0.25, 0.46 + i * 0.17, 0.14, 0.035, 0.071)
    }
    for (let i = 0; i < 3; i++) block(group, grey, 0, 0.37 - 0.02 * i, 0.95 + 0.16 * i, 0.44, 0.03, 0.072)
    block(group, neon(0xff3d64), 0, 0.12, 1.558, 0.37, 0.056, 0.045)
    return group
}

export function ring() {
    const group = new T.Group()
    const amber = neon(0xff921b),
        yellow = neon(0xfffa96),
        white = neon(0xfffeed)
    mesh(group, new T.TorusGeometry(1.45, 0.127, 8, 64), amber)
    mesh(group, new T.TorusGeometry(1.449, 0.067, 8, 64), yellow, 0, 0, 0.099)
    mesh(group, new T.TorusGeometry(1.446, 0.022, 6, 64), white, 0, 0, 0.16)
    for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4
        const mark = mesh(group, new T.TorusGeometry(1.68, 0.025, 5, 16, 0.47), yellow)
        mark.rotation.z = a + 0.13
        const sparkle = mesh(
            group,
            new T.OctahedronGeometry(0.088),
            white,
            Math.cos(a) * 1.655,
            Math.sin(a) * 1.655,
            0.13,
        )
        sparkle.rotation.z = a
        glow(group, 0xff8512, Math.cos(a) * 1.45, Math.sin(a) * 1.45, 0.2, 1.61, 1.61)
    }
    glow(group, 0xff7c16, 0, -1.47, 0.05, 4, 0.78)
    const coin = mesh(group, new T.OctahedronGeometry(0.25), yellow)
    coin.scale.y = 1.5
    glow(group, 0xffa021, 0, 0, 0, 1.12, 1.2)
    return group
}
export function barrier() {
    const g = new T.Group()
    const navy = solid(0x281737),
        red = neon(0xff214b),
        pink = neon(0xffced4),
        dark = solid(0x582043)
    shadow(g, 5, 2, 0.028)
    block(g, navy, 0, 0.99, 0, 2.72, 1.74, 1.18)
    block(g, dark, 0, 0.97, 0.61, 2.38, 1.24, 0.04)
    for (const sign of [-1, 1]) {
        block(g, red, sign * 1.31, 1, 0.62, 0.1, 1.68, 0.08)
        block(g, red, 0, 1 + sign * 0.82, 0.62, 2.72, 0.1, 0.08)
        block(g, red, 0, 0.99, 0.684, 1.46, 0.21, 0.04).rotation.z = sign * 0.75
        block(g, pink, 0, 0.99, 0.712, 1.42, 0.062, 0.03).rotation.z = sign * 0.75
        glow(g, 0xff183c, sign * 1.2, 1.8, 0.74, 1.86, 1.6)
        for (let i = 0; i < 3; i++)
            block(g, red, sign * 0.91, 0.72 + i * 0.26, 0.66, 0.28, 0.077, 0.03).rotation.z = sign * 0.34
    }
    glow(g, 0xff0022, 0, 0.9, 0.77, 2.42, 2.16)
    return g
}

// A single native draw call for a short shower of sparks at each crossing.
export function sparks(scene) {
    const count = 64
    const xyz = new T.BufferAttribute(new Float32Array(count * 3), 3)
    const geometry = new T.BufferGeometry()
    geometry.setAttribute("position", xyz)
    const material = new T.PointsMaterial({
        size: 0.2,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
    })
    const cloud = new T.Points(geometry, material)
    cloud.frustumCulled = false
    scene.add(cloud)
    let age = 1
    return (event, x, dt) => {
        if (event) {
            cloud.position.set(x, 1, 0)
            material.color.setHex(event === "ring" ? 0xffc521 : 0xff172d)
            age = 0
        }
        age += dt
        cloud.visible = age < 0.57
        if (!cloud.visible) return
        material.opacity = 1 - age / 0.57
        for (let i = 0; i < count; i++) {
            const a = i * 2.4
            const r = 0.6 + age * (2 + (i % 13))
            xyz.setXYZ(i, Math.sin(a) * r, Math.cos(a) * r - age * age * 4, age * (i % 11))
        }
        xyz.needsUpdate = true
    }
}
