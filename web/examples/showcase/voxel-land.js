import { seed } from "./bench.js"

export const turf = 1,
    soil = 2,
    slate = 3,
    ore = 4,
    log = 5,
    pine = 6,
    cherry = 7,
    water = 8,
    sand = 9,
    snow = 10,
    copper = 11
export const bark = 12,
    rind = 13,
    needles = 14,
    birch = 20
const grass = 15,
    red = 16,
    yellow = 17,
    blue = 18,
    timber = 19
export const steel = 21,
    ice = 22,
    gold = 23,
    hide = 24,
    glove = 25,
    white = 26,
    dark = 27,
    jacket = 28,
    cloud = 29
export const transparent = (id) => id >= grass && id <= blue
const tint = [
    "#000000",
    "#80bf46",
    "#a96b42",
    "#80899c",
    "#395f70",
    "#ad683c",
    "#58a838",
    "#f2799e",
    "#179cc4",
    "#f6d990",
    "#fffaff",
    "#bf6537",
    "#d08443",
    "#945a39",
    "#328354",
    "#82b642",
    "#fc5a62",
    "#ffca3f",
    "#7b86e5",
    "#8c4c2f",
    "#ede5c6",
    "#3b5668",
    "#80eff1",
    "#ffb642",
    "#a85b33",
    "#533547",
    "#ffffff",
    "#232236",
    "#d8682d",
    "#fffeef",
]

// Pixel art is authored here at 16×16 per tile. No external image files.
export function atlas() {
    const image = document.createElement("canvas")
    image.width = 512
    image.height = 16
    const c = image.getContext("2d")
    const r = seed(814)
    const p = (x, y, w, h, color) => {
        c.fillStyle = color
        c.fillRect(x, y, w, h)
    }
    const dots = (n, size, bright, dark) => {
        for (let i = 0; i < n; i++) {
            const x = (r() * 16) | 0,
                y = (r() * 16) | 0
            p(x, y, 1 + ((r() * size) | 0), 1 + ((r() * size) | 0), i % 2 ? bright : dark)
        }
    }
    for (let id = 1; id < tint.length; id++) {
        c.save()
        c.translate(id * 16, 0)
        c.beginPath()
        c.rect(0, 0, 16, 16)
        c.clip()
        if (!transparent(id)) p(0, 0, 16, 16, tint[id])
        if (id <= birch && !transparent(id)) dots(129, 2, "#fff8c514", "#3d265416")
        if (id === turf) {
            dots(43, 2, "#cff7764c", "#45963557")
            for (let k = 0; k < 8; k++) p((r() * 16) | 0, (r() * 16) | 0, 2, 1, "#dfef7e63")
        }
        if (id === soil || id === rind) {
            dots(15, 3, "#fbad6059", "#6c384381")
            if (id === rind) {
                for (let i = 0; i < 16; i++) {
                    const h = 3 + ((r() * 4) | 0)
                    p(i, 0, 1, h + 2, "#653d2f")
                    p(i, 0, 1, h + 1, "#558c30")
                    p(i, 0, 1, h - 1, i % 3 ? "#86be3b" : "#99cd40")
                }
            }
        }
        if (id === slate || id === ore) {
            dots(19, 4, "#d2e1db37", "#1a254346")
            if (id === ore)
                for (const [x, y, s] of [
                    [2, 2, 4],
                    [11, 4, 3],
                    [5, 9, 5],
                    [12, 12, 2],
                ]) {
                    p(x - 1, y, s + 2, s + 1, "#173b52")
                    p(x, y, s, s, "#15c7c7")
                    p(x, y, s, 1, "#ceffef")
                    p(x, y + 1, 1, s - 1, "#83ffed")
                    p(x + s - 1, y + 2, 1, s - 2, "#1b94b8")
                    p(x + 1, y + 1, 2, 1, "#59faff")
                }
        }
        if (id === pine || id === cherry || id === needles) {
            dots(42, 3, "#ffff9a33", "#14264746")
            dots(21, 2, id === cherry ? "#ffddd0a1" : "#c9f26665", "#152c4352")
        }
        if (id === water) {
            p(0, 0, 16, 16, "#19b6d3")
            for (let k = 0; k < 12; k++)
                p((r() * 16) | 0, (r() * 16) | 0, 2 + ((r() * 5) | 0), 1, k % 3 ? "#f2ffff37" : "#00419f33")
        }
        if (id === log || id === timber) {
            for (let i = 0; i < 16; i++) {
                p(i, (r() * 4) | 0, 1, 10 + ((r() * 9) | 0), i % 3 ? "#4f2d2846" : "#ffe0913d")
                p(i, (r() * 16) | 0, 1, 3, "#3e1e2f54")
            }
        }
        if (id === bark)
            for (let i = 0; i < 8; i += 2) {
                c.strokeStyle = "#79473699"
                c.lineWidth = 1
                c.strokeRect(i + 0.5, i + 0.5, 15 - 2 * i, 15 - 2 * i)
            }
        if (id === birch)
            for (let k = 0; k < 8; k++) {
                p(k % 2 ? 0 : 11, (r() * 16) | 0, 2 + ((r() * 4) | 0), 1, "#433547")
            }
        if (id === copper) {
            p(0, 0, 16, 16, "#82402c")
            for (let j = 0; j < 2; j++)
                for (let i = 0; i < 2; i++) {
                    p(i * 8, j * 8, 7, 7, "#db7336")
                    p(i * 8, j * 8, 7, 1, "#ffd282")
                    p(i * 8, j * 8, 1, 7, "#ffaf51")
                    p(i * 8 + 1, j * 8 + 6, 6, 1, "#ad4e35")
                    p(i * 8 + 2, j * 8 + 2, 2, 2, "#ac5132")
                    p(i * 8 + 2, j * 8 + 2, 1, 1, "#ffe498")
                }
        }
        if (id === grass) {
            for (let i = 0; i < 15; i++) {
                const x = (r() * 16) | 0,
                    h = 3 + ((r() * 10) | 0)
                const color = ["#467b26", "#93c036", "#6baa2a", "#abc940"][i % 4]
                p(x, 16 - h, 1, h, color)
                p(x + (x > 8 ? 1 : -1), 14 - h, 1, 3, color)
            }
        }
        if (id >= red && id <= blue) {
            for (const [x, y] of [
                [3, 7],
                [11, 3],
                [8, 10],
            ]) {
                p(x, y, 1, 16 - y, "#328135")
                p(x + 1, y + 1, 1, 16 - y, "#6eac2a")
                p(x - 2, y + 4, 3, 2, "#5d9e28")
                p(x + 1, y + 3, 3, 2, "#94c532")
                p(x - 1, y - 2, 3, 5, tint[id])
                p(x - 2, y - 1, 5, 3, tint[id])
                p(x - 1, y - 2, 3, 1, "#fff5dda1")
                p(x - 1, y, 2, 2, "#ffed92")
            }
        }
        if (id >= steel && id <= jacket && id !== white) dots(36, 2, "#fffeea12", "#1c10361a")
        c.restore()
    }
    return image
}

// Unit cube faces in local coordinates. Each first vertex is the top left
// of its texture, with U and V spanning the other two axes.
const sides = [
    [[0, 1, 0], [1, 0, 0], [0, 0, 1], 0, 1, 0, 1.08],
    [[0, 0, 0], [1, 0, 0], [0, 0, 1], 0, -1, 0, 0.51],
    [[0, 1, 0], [1, 0, 0], [0, -1, 0], 0, 0, -1, 0.88],
    [[0, 1, 1], [1, 0, 0], [0, -1, 0], 0, 0, 1, 0.67],
    [[0, 1, 0], [0, 0, 1], [0, -1, 0], -1, 0, 0, 0.68],
    [[1, 1, 0], [0, 0, 1], [0, -1, 0], 1, 0, 0, 0.99],
]
const corners = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 0],
    [1, 1],
    [0, 1],
]
export class Mesh {
    constructor(size = 32768) {
        this.data = new Float32Array(size)
        this.used = 0
    }
    reset() {
        this.used = 0
    }
    quad(x, y, z, a, b, d, id, light, ao = null) {
        if (this.used + 42 > this.data.length) {
            const next = new Float32Array(this.data.length * 2)
            next.set(this.data)
            this.data = next
        }
        let i = this.used
        const vals = this.data
        for (const [u, v] of corners) {
            vals[i++] = x + a[0] + u * b[0] + v * d[0]
            vals[i++] = y + a[1] + u * b[1] + v * d[1]
            vals[i++] = z + a[2] + u * b[2] + v * d[2]
            vals[i++] = u
            vals[i++] = v
            vals[i++] = id
            vals[i++] = light * (ao ? ao[u + 2 * v] : 1)
        }
        this.used = i
    }
    // Affine basis supplied by the ECS hierarchy, or an axis-aligned world box.
    box(x, y, z, w, h, l, id, angle = 0, g = null, brightness = 1) {
        const a = Math.cos(angle),
            b = Math.sin(angle)
        const vector = (p, center) => {
            const X = (p[0] - center) * w,
                Y = (p[1] - center) * h,
                Z = (p[2] - center) * l
            if (g)
                return [g.xx * X + g.yx * Y + g.zx * Z, g.xy * X + g.yy * Y + g.zy * Z, g.xz * X + g.yz * Y + g.zz * Z]
            return [a * X - b * Z, Y, b * X + a * Z]
        }
        for (const [p, u, v, , , , tone] of sides) {
            this.quad(x, y, z, vector(p, 0.5), vector(u, 0), vector(v, 0), id, brightness * tone)
        }
    }
}

const size = 88,
    height = 38,
    minX = -44,
    minZ = -32
const offset = (x, y, z) => x - minX + (z - minZ) * size + y * size * size
const inside = (x, y, z) => x >= minX && x < minX + size && z >= minZ && z < minZ + size && y >= 0 && y < height
const peak = (x, z, cx, cz, h, fall) => h - fall * Math.hypot(x - cx, z - cz)

export function landscape() {
    const blocks = new Uint8Array(size * size * height)
    const rand = seed(568)
    const get = (x, y, z) => (inside(x, y, z) ? blocks[offset(x, y, z)] : 0)
    const put = (x, y, z, id) => {
        if (inside(x, y, z)) blocks[offset(x, y, z)] = id
    }
    const solid = (x, y, z) => {
        const id = get(x, y, z)
        return id !== 0 && id !== water && !transparent(id)
    }
    const trees = []
    for (let x = minX; x < minX + size; x++)
        for (let z = minZ; z < minZ + size; z++) {
            const lake = Math.hypot((x + 2) * 0.625, z - 13)
            let h =
                5 +
                1.1 * Math.sin(x * 0.33) +
                0.65 * Math.sin(z * 0.47) +
                0.42 * Math.sin(x * 0.83 + z * 0.26) +
                rand() * 0.36
            if (x > -7 && x < 7 && z >= -6 && z <= 5) h = 5.2
            if (lake < 9) h = Math.min(h, 2 + (lake - 5) * 0.85 + rand() * 0.42)
            const rock =
                Math.max(
                    peak(x, z, -28, 31, 21, 0.95),
                    peak(x, z, 6, 48, 21, 0.82),
                    peak(x, z, 28, 33, 21, 0.89),
                    peak(x, z, -17, 39, 16, 0.77),
                    peak(x, z, 17, 45, 18, 0.83),
                    peak(x, z, 29, -20, 19, 0.81),
                    peak(x, z, -32, -12, 18, 0.88),
                ) +
                1.6 * Math.sin(x * 0.58 + z * 0.37) +
                1.15 * Math.cos(x * 0.39 - z * 0.67) +
                rand() * 1.3
            h = Math.max(1, Math.floor(Math.max(h, rock)))
            const ground = h < 5 && lake < 10 ? sand : h > 15 ? snow : h > 10 ? slate : turf
            for (let y = 0; y <= h; y++) put(x, y, z, y === h ? ground : y > h - 3 && ground === turf ? soil : slate)
            for (let y = h + 1; y <= 4; y++) put(x, y, z, water)
            if (ground === turf && h >= 5) {
                const distance = Math.hypot(x, z)
                if (distance > 14 && rand() < 0.021) trees.push([x, h + 1, z, rand() > 0.26 ? needles : pine])
                else if ((Math.abs(x) > 3 || z > 3) && rand() < 0.28)
                    put(x, h + 1, z, rand() < 0.64 ? grass : red + ((rand() * 3) | 0))
            }
        }
    trees.push([-7, 6, 5, cherry], [-9, 6, -1, pine], [7, 6, 5, pine], [10, 6, 7, cherry], [-12, 6, 8, pine])
    for (const [x, base, z, leaf] of trees) {
        const trunk = leaf === cherry ? birch : log
        const h = leaf === needles ? 5 + ((rand() * 4) | 0) : 4 + ((rand() * 2) | 0)
        if (Math.abs(x - 2) < 5 && z >= 16 && z < 32) continue
        for (let j = 0; j < h; j++) put(x, base + j, z, trunk)
        for (let y = h - 2; y <= h + 1; y++) {
            const radius = leaf === needles ? (h + 1 - y > 1 ? 2 : 1) : y >= h ? 1 : 2
            for (let a = -radius; a <= radius; a++)
                for (let b = -radius; b <= radius; b++) {
                    if (Math.abs(a) + Math.abs(b) > radius * 1.65 && rand() > 0.25) continue
                    if (!get(x + a, base + y, z + b)) put(x + a, base + y, z + b, leaf)
                }
        }
    }
    // A quartz seam at the lip of the lake is the first mining target.
    put(0, 6, 2, ore)
    for (const [x, z, id] of [
        [-4, 2, slate],
        [-5, 2, ore],
        [-3, 3, red],
        [2, 2, yellow],
        [4, 3, slate],
        [5, 3, ore],
        [4, 1, blue],
        [-2, 4, grass],
        [1, 4, red],
    ])
        put(x, 6, z, id)
    for (let i = 0; i < 240; i++) {
        const x = (rand() * 74 - 37) | 0,
            z = (rand() * 70 - 25) | 0,
            y = (rand() * 8) | 0
        if (get(x, y, z) === slate) put(x, y, z, ore)
    }
    return { get, put, solid, inside, blocks }
}

export function terrain(world) {
    const mesh = new Mesh(1600000)
    const { get, solid } = world
    const ao = new Float32Array(4)
    for (let x = minX; x < minX + size; x++)
        for (let z = minZ; z < minZ + size; z++) {
            for (let y = 1; y < height; y++) {
                const id = get(x, y, z)
                if (!id) continue
                if (transparent(id)) {
                    mesh.quad(x, y, z, [0.14, 0.61, 0.14], [0.72, 0, 0.72], [0, -0.61, 0], id, 1.07)
                    mesh.quad(x, y, z, [0.86, 0.61, 0.14], [-0.72, 0, 0.72], [0, -0.61, 0], id, 0.98)
                    continue
                }
                for (const [p, u, v, dx, dy, dz, light] of sides) {
                    const X = x + dx,
                        Y = y + dy,
                        Z = z + dz
                    if (solid(X, Y, Z) || (id === water && get(X, Y, Z) === water)) continue
                    const surface =
                        id === turf ? (dy === 1 ? turf : dy === -1 ? soil : rind) : id === log && dy !== 0 ? bark : id
                    for (let k = 0; k < 4; k++) {
                        const a = (k & 1) * 2 - 1,
                            b = (k & 2) - 1
                        const ax = u[0] * a,
                            ay = u[1] * a,
                            az = u[2] * a,
                            bx = v[0] * b,
                            by = v[1] * b,
                            bz = v[2] * b
                        const side1 = solid(X + ax, Y + ay, Z + az),
                            side2 = solid(X + bx, Y + by, Z + bz)
                        const corner = solid(X + ax + bx, Y + ay + by, Z + az + bz)
                        ao[k] = side1 && side2 ? 0.56 : 1 - (Number(side1) + Number(side2) + Number(corner)) * 0.135
                    }
                    let shade = 1
                    for (let d = 1; d < 10; d++) {
                        if (solid(x + Math.round(d * 0.68), y + d, z - Math.round(d * 0.44))) {
                            shade = 0.71
                            break
                        }
                    }
                    mesh.quad(x, y, z, p, u, v, surface, light * shade, ao)
                }
            }
        }
    const random = seed(984)
    for (let i = 0; i < 30; i++) {
        const x = random() * 136 - 68,
            z = random() * 112 - 46,
            y = 19 + random() * 12
        for (let n = 0; n < 4; n++)
            mesh.box(
                x + n * 3,
                y + random() * 2,
                z + (random() - 0.5) * 4,
                4 + random() * 7,
                1 + random() * 1.3,
                4 + random() * 5,
                cloud,
            )
    }
    return mesh
}
