import { component, f32, layout, withRow, type ComponentType, type Data } from "./component.js"

export interface Vec3 {
    x: number
    y: number
    z: number
}
export interface Quat extends Vec3 {
    w: number
}
type TransformInput = Partial<Vec3> & {
    translation?: Partial<Vec3>
    rotation?: Quat
    scale?: Partial<Vec3>
    rx?: number
    ry?: number
    rz?: number
    sx?: number
    sy?: number
    sz?: number
    qx?: number
    qy?: number
    qz?: number
    qw?: number
}

const packed = component({
    x: f32(0),
    y: f32(0),
    z: f32(0),
    qx: f32(0),
    qy: f32(0),
    qz: f32(0),
    qw: f32(1),
    sx: f32(1),
    sy: f32(1),
    sz: f32(1),
})

// Only the ten ABI scalars are enumerable. Vector aliases always point at the
// same row, so t.translation.x, t.x and the Three.js adapter agree.
class TransformRow {
    declare x: number
    declare y: number
    declare z: number
    declare qx: number
    declare qy: number
    declare qz: number
    declare qw: number
    declare sx: number
    declare sy: number
    declare sz: number

    get translation(): Vec3 {
        const t = this
        return {
            get x() {
                return t.x
            },
            set x(v) {
                t.x = v
            },
            get y() {
                return t.y
            },
            set y(v) {
                t.y = v
            },
            get z() {
                return t.z
            },
            set z(v) {
                t.z = v
            },
        }
    }
    set translation(v: Vec3) {
        this.x = v.x
        this.y = v.y
        this.z = v.z
    }

    get scale(): Vec3 {
        const t = this
        return {
            get x() {
                return t.sx
            },
            set x(v) {
                t.sx = v
            },
            get y() {
                return t.sy
            },
            set y(v) {
                t.sy = v
            },
            get z() {
                return t.sz
            },
            set z(v) {
                t.sz = v
            },
        }
    }
    set scale(v: Vec3) {
        this.sx = v.x
        this.sy = v.y
        this.sz = v.z
    }

    get rotation(): Quat {
        const t = this
        return {
            get x() {
                return t.qx
            },
            set x(v) {
                t.qx = v
            },
            get y() {
                return t.qy
            },
            set y(v) {
                t.qy = v
            },
            get z() {
                return t.qz
            },
            set z(v) {
                t.qz = v
            },
            get w() {
                return t.qw
            },
            set w(v) {
                t.qw = v
            },
        }
    }
    set rotation(q: Quat) {
        this.qx = q.x
        this.qy = q.y
        this.qz = q.z
        this.qw = q.w
    }

    // Legacy XYZ Euler angles in radians, computed only when requested.
    get rx() {
        return euler(this)[0]
    }
    get ry() {
        return euler(this)[1]
    }
    get rz() {
        return euler(this)[2]
    }
    set rx(x: number) {
        const [, y, z] = euler(this)
        setEuler(this, x, y, z)
    }
    set ry(y: number) {
        const [x, , z] = euler(this)
        setEuler(this, x, y, z)
    }
    set rz(z: number) {
        const [x, y] = euler(this)
        setEuler(this, x, y, z)
    }
}

function euler({ qx: x, qy: y, qz: z, qw: w }: TransformRow) {
    const s = 2 * (x * z + w * y)
    const pitch = Math.asin(Math.max(-1, Math.min(1, s)))
    if (Math.abs(s) >= 0.9999999) return [Math.atan2(2 * (y * z + w * x), 1 - 2 * (x * x + z * z)), pitch, 0]
    return [
        Math.atan2(2 * (w * x - y * z), 1 - 2 * (x * x + y * y)),
        pitch,
        Math.atan2(2 * (w * z - x * y), 1 - 2 * (y * y + z * z)),
    ]
}
function setEuler(t: TransformRow, x: number, y: number, z: number) {
    if (![x, y, z].every(Number.isFinite)) throw new TypeError("Expected finite XYZ angles")
    const a = Math.sin(x / 2),
        b = Math.sin(y / 2),
        c = Math.sin(z / 2)
    const d = Math.cos(x / 2),
        e = Math.cos(y / 2),
        f = Math.cos(z / 2)
    t.qx = a * e * f + d * b * c
    t.qy = d * b * f - a * e * c
    t.qz = d * e * c + a * b * f
    t.qw = d * e * f - a * b * c
}
function transformRow(data: Data): TransformRow {
    return Object.setPrototypeOf(data, TransformRow.prototype) as unknown as TransformRow
}
function initTransform(input: TransformInput = {}) {
    const { translation, rotation, scale, rx, ry, rz, ...flat } = input
    const data = packed(flat).fields
    const t = transformRow(data)
    if (translation) Object.assign(t.translation, translation)
    if (scale) Object.assign(t.scale, scale)
    if (rotation) t.rotation = rotation
    if (rx !== undefined || ry !== undefined || rz !== undefined) setEuler(t, rx ?? 0, ry ?? 0, rz ?? 0)
    return data
}

/** Local translation, quaternion and scale. Defaults to the identity. */
export const Transform = withRow(packed, initTransform, transformRow)
/** Parent-space displacement per second. */
export const LinearVelocity = component({ x: f32(0), y: f32(0), z: f32(0) })
/** Local angular velocity in radians per second. */
export const LinearRotation = component({ x: f32(0), y: f32(0), z: f32(0) })

// Keep these IDs in sync with src/web/native.blood. Identity matters even
// when a user-defined schema is identical to a built-in one.
export const nativeTypes: readonly ComponentType[] = [Transform, LinearVelocity, LinearRotation]
export function nativeId(type: ComponentType) {
    return nativeTypes.indexOf(type)
}

/** Internal, valid until the next structural change. A system holds the world
 * for the entire iteration. A concurrent read of a different pool can grow memory. */
export class NativeColumn {
    readonly #memory: WebAssembly.Memory
    readonly #base: number
    readonly #rows: number
    readonly #count: number
    readonly #width: number
    #floats: Float32Array
    #indices: Uint32Array

    constructor(memory: WebAssembly.Memory, type: ComponentType, info: Uint32Array) {
        this.#memory = memory
        this.#base = info[0] / 4
        this.#rows = info[1] / 4
        this.#count = info[2]
        this.#width = layout(type).words
        if (info[3] !== this.#width * 4) throw new Error("Native component layout mismatch")
        this.#floats = new Float32Array(memory.buffer)
        this.#indices = new Uint32Array(memory.buffer)
    }

    #offset(slot: number) {
        if (!this.#floats.byteLength) {
            this.#floats = new Float32Array(this.#memory.buffer)
            this.#indices = new Uint32Array(this.#memory.buffer)
        }
        // Sparse rows are one-based u64. A wasm32 pool fits in the low word.
        const row = slot < this.#count ? this.#indices[this.#rows + slot * 2] : 0
        return row ? this.#base + (row - 1) * this.#width : -1
    }

    read(slot: number): Data | undefined {
        const i = this.#offset(slot)
        if (i < 0) return undefined
        const v = this.#floats
        if (this.#width === 3) return { x: v[i], y: v[i + 1], z: v[i + 2] }
        return {
            x: v[i],
            y: v[i + 1],
            z: v[i + 2],
            qx: v[i + 3],
            qy: v[i + 4],
            qz: v[i + 5],
            qw: v[i + 6],
            sx: v[i + 7],
            sy: v[i + 8],
            sz: v[i + 9],
        }
    }

    write(slot: number, d: Data) {
        const i = this.#offset(slot)
        if (i < 0) throw new Error("Missing native component")
        const v = this.#floats
        v[i] = d.x as number
        v[i + 1] = d.y as number
        v[i + 2] = d.z as number
        if (this.#width === 3) return
        const { qx, qy, qz, qw } = d as Record<string, number>
        const size = Math.hypot(qx, qy, qz, qw)
        v[i + 3] = qx / size
        v[i + 4] = qy / size
        v[i + 5] = qz / size
        v[i + 6] = qw / size
        v[i + 7] = d.sx as number
        v[i + 8] = d.sy as number
        v[i + 9] = d.sz as number
    }
}

// Native inputs use the same strict finite-f32 rules as dynamic components.
// Called before publishing any edit, including edits to unrelated component types.
export function validateNative(type: ComponentType, row: Data) {
    const { fields } = layout(type)
    if (Object.keys(row).length !== fields.length) throw new TypeError("Unexpected component fields")
    for (const { key } of fields) {
        const v = row[key]
        if (!Object.hasOwn(row, key) || typeof v !== "number" || !Number.isFinite(Math.fround(v))) {
            throw new TypeError("Expected f32 for field " + key)
        }
    }
    if (type === Transform) {
        const { qx, qy, qz, qw } = row as Record<string, number>
        if (qx === 0 && qy === 0 && qz === 0 && qw === 0) throw new TypeError("Expected a non-zero quaternion")
    }
}
