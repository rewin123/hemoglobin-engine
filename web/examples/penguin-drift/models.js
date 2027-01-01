import * as T from "three"

export const ink = 0x132745,
    milk = 0xfffcf4,
    mango = 0xff9311,
    coral = 0xff283a
const finish = (color, shine = 0x14141b) => new T.MeshPhongMaterial({ color, specular: shine, shininess: 28 })
const rubber = (color) => new T.MeshBasicMaterial({ color })
const ball = new T.SphereGeometry(1, 24, 16)
const plain = new T.BoxGeometry()
export function piece(parent, geo, mat, x, y, z, w, h, d) {
    const mesh = new T.Mesh(geo, typeof mat === "number" ? finish(mat) : mat)
    mesh.scale.set(w, h, d)
    mesh.position.set(x, y, z)
    parent.add(mesh)
    return mesh
}
export function oval(parent, color, ...dims) {
    return piece(parent, ball, color, ...dims)
}
export function block(parent, color, ...dims) {
    return piece(parent, plain, color, ...dims)
}

// The white bib follows the curve of the head, dipping between the two eyes.
function bib() {
    const vertices = [],
        faces = []
    const columns = 48,
        rows = 22
    for (let j = 0; j <= rows; j++)
        for (let i = 0; i <= columns; i++) {
            const a = (i / columns - 0.5) * 2.75
            const top = 0.71 - 0.24 * Math.exp(-a * a * 11) - 0.48 * (a / 1.37) ** 4
            const b = -1.42 + ((top + 1.42) * j) / rows
            const u = a * (1 - 0.19 * Math.pow(Math.abs(j / rows - 0.49) * 2, 5))
            vertices.push(Math.cos(b) * Math.sin(u), Math.sin(b), Math.cos(b) * Math.cos(u))
            const k = vertices.length / 3 - 1
            if (i * j) faces.push(k - columns - 2, k - columns - 1, k, k - columns - 2, k, k - 1)
        }
    const geo = new T.BufferGeometry()
    geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3))
    geo.setIndex(faces)
    geo.computeVertexNormals()
    return geo
}

function ribbon(parent, color, side) {
    const strip = new T.Group()
    parent.add(strip)
    const points = []
    for (let i = 0; i <= 20; i++) {
        const t = i / 20
        points.push(new T.Vector3((0.47 + t * 1.5) * side, 1.03 + t * 0.84 + Math.sin(t * 7) * 0.14, 0.43 - t * 2.1))
    }
    const geometry = new T.TubeGeometry(new T.CatmullRomCurve3(points), 40, 0.147, 9)
    const colors = []
    for (let i = 0; i < geometry.attributes.position.count; i++) {
        const n = Math.floor(i / 10)
        const tint = new T.Color(n === 33 || n === 35 ? 0xffac50 : color)
        colors.push(tint.r, tint.g, tint.b)
    }
    geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3))
    strip.add(new T.Mesh(geometry, new T.MeshPhongMaterial({ vertexColors: true })))
    oval(strip, color, 1.966, 1.97, -1.67, 0.147, 0.152, 0.147)
    strip.scale.z = 0.85
    return strip
}

export function penguin(accessory = "scarf", color = coral) {
    const root = new T.Group(),
        head = new T.Group(),
        feet = [],
        wings = [],
        eyes = []
    const dark = finish(ink),
        light = finish(milk, 0x09090c)
    const cloth = finish(color)
    oval(root, dark, 0, 0.79, -0.23, 0.95, 0.77, 1.42)
    oval(root, light, 0, 0.55, -0.03, 0.82, 0.56, 1.36)
    head.position.set(0, 1.33, 0.68)
    root.add(head)
    oval(head, dark, 0, 0, 0, 0.955, 0.926, 0.905)
    piece(head, bib(), light, 0, 0, 0, 0.965, 0.936, 0.915)
    for (const side of [-1, 1]) {
        const foot = oval(root, mango, side * 0.43, 0.87, -1.45, 0.31, 0.16, 0.53)
        foot.rotation.set(0.54, side * -0.15, side * -0.12)
        feet.push(foot)
        const wing = new T.Group()
        root.add(wing)
        wing.position.set(0.66 * side, 0.91, -0.02)
        const flipper = oval(wing, dark, 0.53 * side, 0, 0, 0.81, 0.148, 0.34)
        flipper.rotation.y = side * 0.37
        wing.rotation.z = 0.16 * side
        wings.push(wing)
        const eye = new T.Group()
        eye.position.set(side * 0.37, 0.09, 0.838)
        eye.rotation.y = side * 0.3
        head.add(eye)
        oval(eye, 0x080f20, 0, 0, 0, 0.145, 0.198, 0.081)
        oval(eye, rubber(0x243351), 0, -0.061, 0.024, 0.113, 0.108, 0.056)
        oval(eye, rubber(0x080d20), 0, 0.017, 0.024, 0.123, 0.149, 0.065)
        oval(eye, rubber(0xffffff), -0.04, 0.085, 0.108, 0.048, 0.052, 0.016)
        oval(eye, rubber(0xe4fdff), 0.05, -0.036, 0.099, 0.022, 0.023, 0.012)
        eyes.push(eye)
        const blush = oval(head, rubber(0xff9f98), side * 0.59, -0.116, 0.719, 0.135, 0.062, 0.025)
        blush.rotation.y = side * 0.7
        blush.rotation.x = 0.15
    }
    oval(head, 0x832420, 0, -0.15, 0.91, 0.204, 0.128, 0.145)
    oval(head, 0xff6820, 0, -0.205, 0.913, 0.164, 0.093, 0.173)
    const beak = oval(head, 0xffac0c, 0, -0.098, 0.962, 0.222, 0.098, 0.209)
    beak.rotation.x = 0.14
    let tail
    if (accessory === "scarf") {
        oval(root, cloth, 0, 0.913, 0.516, 1.019, 0.244, 1.146).rotation.z = -0.1
        oval(root, cloth, 0.85, 0.96, 0.53, 0.253, 0.25, 0.3)
        oval(root, cloth, 0, 1.34, 0.04, 0.89, 0.26, 0.92).rotation.z = -0.1
        tail = ribbon(root, color, 1)
        const tuft = oval(head, dark, 0.015, 0.894, 0, 0.088, 0.236, 0.093)
        tuft.rotation.z = 0.82
        oval(head, dark, -0.068, 0.875, 0, 0.079, 0.176, 0.093).rotation.z = -0.43
    } else {
        const hat = new T.Group()
        head.add(hat)
        hat.rotation.z = accessory === "hat" ? 0.19 : -0.23
        oval(hat, cloth, 0, 0.687, -0.03, 0.82, 0.59, 0.78)
        const cuff = piece(hat, new T.TorusGeometry(0.798, 0.134, 12, 36), cloth, 0, 0.571, -0.01, 1, 1, 1)
        cuff.rotation.x = Math.PI / 2
        for (let i = 0; i < 18; i++) {
            const a = (i * Math.PI) / 9
            oval(hat, cloth, Math.sin(a) * 0.839, 0.563, Math.cos(a) * 0.812, 0.156, 0.155, 0.146)
        }
        oval(hat, light, 0, 1.322, 0, 0.24, 0.23, 0.24)
    }
    return {
        root,
        animate(t, bank, air, phase = 0) {
            head.rotation.z = Math.cos(t * 2.7 + phase) * 0.06 - bank * 0.1
            head.rotation.x = Math.sin(t * 4 + phase) * 0.045 - 0.07
            const blink = Math.max(0.075, Math.min(1, Math.abs(((t + phase + 1.6) % 4) - 2) * 12))
            for (const eye of eyes) eye.scale.y = blink
            if (tail) tail.rotation.x = 0.08 + Math.sin(t * 6) * 0.09
            for (let i = 0; i < 2; i++) {
                feet[i].rotation.x = 0.64 + Math.sin(t * 7 + phase + i * Math.PI) * 0.34
                wings[i].rotation.z =
                    (2 * i - 1) * (-0.11 + Math.sin(t * (air ? 13 : 4) + phase) * 0.17 + (air ? 0.32 : 0)) +
                    bank * 0.26
            }
        },
    }
}

// One mesh and one draw call for the flock. Bake the tiny model in local space.
export function bake(group) {
    group.updateMatrixWorld(true)
    const positions = [],
        normals = [],
        colors = [],
        indices = []
    const vector = new T.Vector3()
    group.traverse((mesh) => {
        if (!mesh.isMesh) return
        const { position, normal } = mesh.geometry.attributes
        const base = positions.length / 3,
            c = mesh.material.color
        const matrix = new T.Matrix3().getNormalMatrix(mesh.matrixWorld)
        for (let i = 0; i < position.count; i++) {
            vector.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).toArray(positions, positions.length)
            vector.fromBufferAttribute(normal, i).applyNormalMatrix(matrix).toArray(normals, normals.length)
            colors.push(c.r, c.g, c.b)
        }
        if (mesh.geometry.index) for (const i of mesh.geometry.index.array) indices.push(base + i)
        else for (let i = 0; i < position.count; i++) indices.push(base + i)
    })
    const g = new T.BufferGeometry()
    g.setAttribute("position", new T.Float32BufferAttribute(positions, 3))
    g.setAttribute("normal", new T.Float32BufferAttribute(normals, 3))
    g.setAttribute("color", new T.Float32BufferAttribute(colors, 3))
    g.setIndex(indices)
    return g
}
export function tiny() {
    const group = new T.Group(),
        sphere = new T.SphereGeometry(1, 7, 5)
    const part = (color, ...dims) => piece(group, sphere, color, ...dims)
    part(ink, 0, 0.54, 0, 0.74, 0.56, 1.07)
    part(milk, 0, 0.39, 0.18, 0.68, 0.39, 0.95)
    part(ink, 0, 0.94, 0.56, 0.67, 0.67, 0.62)
    part(milk, 0, 0.87, 0.85, 0.58, 0.52, 0.39)
    part(mango, 0, 0.84, 1.23, 0.205, 0.097, 0.174)
    for (const s of [-1, 1]) {
        part(ink, s * 0.235, 1, 1.19, 0.084, 0.093, 0.056)
        part(ink, s * 0.8, 0.58, -0.06, 0.46, 0.085, 0.23).rotation.y = s * 0.45
        part(mango, s * 0.26, 0.48, -0.97, 0.227, 0.13, 0.35).rotation.x = 0.32
    }
    return bake(group)
}
export function shadowMaterial() {
    const canvas = document.createElement("canvas")
    canvas.width = canvas.height = 96
    const ctx = canvas.getContext("2d"),
        grad = ctx.createRadialGradient(48, 48, 3, 48, 48, 48)
    grad.addColorStop(0, "#184095c9")
    grad.addColorStop(0.58, "#3169b787")
    grad.addColorStop(1, "#4882d700")
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 96, 96)
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    return new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
}
