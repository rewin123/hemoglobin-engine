import { component, f32, i32 } from "./component.js"
import type { Vec3 as NativeVec3 } from "./native.js"
import { simd128 } from "./vectors-wasm.js"

export interface Vec2 {
    x: number
    y: number
}
export type Vec3 = NativeVec3
export interface Vec4 extends Vec3 {
    w: number
}
export type Vec2i = Vec2
export type Vec3i = Vec3
export type Vec4i = Vec4

type Kind = "f32" | "i32"
type Binary = "add" | "sub" | "mul" | "cross"
type Kernel = {
    memory: WebAssembly.Memory
    operands: WebAssembly.Global
} & Record<`${Kind}_${Binary}`, () => void>
  & Record<`${Kind}_scale`, (factor: number) => void>
  & Record<`${Kind}_dot`, (width: number) => number>

function instantiate() {
    const bytes = Uint8Array.from(atob(simd128), ch => ch.charCodeAt(0))
    const wasm = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports as Kernel
    const { buffer } = wasm.memory
    const ptr = wasm.operands.value
    return { wasm, f32: new Float32Array(buffer, ptr, 8), i32: new Int32Array(buffer, ptr, 8) }
}

// Lazy, synchronous and private to this JS realm. No network request or shared state between workers.
let registers: ReturnType<typeof instantiate> | undefined

function signed(value: number) {
    if (!Number.isSafeInteger(value)) throw new TypeError("Expected an integer representable exactly in JS")
    return value | 0
}

function math<T extends Vec2 & Partial<Vec4>>(
    width: 2 | 3 | 4, kind: Kind, make: (x: number, y: number, z: number, w: number) => T,
) {
    const cast = kind === "f32" ? Math.fround : signed

    function load(a: T, b?: T) {
        const state = registers ??= instantiate()
        // Evaluate every getter before touching scratch memory. A getter can itself call a vector operation.
        const ax = cast(a.x), ay = cast(a.y)
        const az = width >= 3 ? cast(a.z!) : 0, aw = width === 4 ? cast(a.w!) : 0
        const bx = b ? cast(b.x) : 0, by = b ? cast(b.y) : 0
        const bz = b && width >= 3 ? cast(b.z!) : 0, bw = b && width === 4 ? cast(b.w!) : 0
        const data = state[kind]
        data[0] = ax
        data[1] = ay
        data[2] = az
        data[3] = aw
        data[4] = bx
        data[5] = by
        data[6] = bz
        data[7] = bw
        return state
    }

    function result(data: Float32Array | Int32Array) {
        return make(data[0], data[1], data[2], data[3])
    }

    function binary(op: Binary) {
        const key = `${kind}_${op}` as const
        return (a: T, b: T): T => {
            const state = load(a, b)
            state.wasm[key]()
            return result(state[kind])
        }
    }

    function scale(a: T, factor: number): T {
        const k = cast(factor)
        const state = load(a)
        state.wasm[`${kind}_scale`](k)
        return result(state[kind])
    }

    function dot(a: T, b: T): number {
        return load(a, b).wasm[`${kind}_dot`](width)
    }

    const common = { add: binary("add"), sub: binary("sub"), mul: binary("mul"), scale, dot }
    return { common, cross: binary("cross") }
}

function vec2(x = 0, y = 0): Vec2 {
    return { x: Math.fround(x), y: Math.fround(y) }
}
function vec3(x = 0, y = 0, z = 0): Vec3 {
    return { x: Math.fround(x), y: Math.fround(y), z: Math.fround(z) }
}
function vec4(x = 0, y = 0, z = 0, w = 0): Vec4 {
    return { x: Math.fround(x), y: Math.fround(y), z: Math.fround(z), w: Math.fround(w) }
}
function vec2i(x = 0, y = 0): Vec2i {
    return { x: signed(x), y: signed(y) }
}
function vec3i(x = 0, y = 0, z = 0): Vec3i {
    return { x: signed(x), y: signed(y), z: signed(z) }
}
function vec4i(x = 0, y = 0, z = 0, w = 0): Vec4i {
    return { x: signed(x), y: signed(y), z: signed(z), w: signed(w) }
}

const xyz = math(3, "f32", vec3)
const xyzi = math(3, "i32", vec3i)

// Each component is created once. Vec3.component and LinearVelocity have distinct identities.
export const Vec2 = Object.assign(vec2, math(2, "f32", vec2).common, {
    component: component({ x: f32(0), y: f32(0) }),
})
export const Vec3 = Object.assign(vec3, xyz.common, {
    cross: xyz.cross,
    component: component({ x: f32(0), y: f32(0), z: f32(0) }),
})
export const Vec4 = Object.assign(vec4, math(4, "f32", vec4).common, {
    component: component({ x: f32(0), y: f32(0), z: f32(0), w: f32(0) }),
})
export const Vec2i = Object.assign(vec2i, math(2, "i32", vec2i).common, {
    component: component({ x: i32(0), y: i32(0) }),
})
export const Vec3i = Object.assign(vec3i, xyzi.common, {
    cross: xyzi.cross,
    component: component({ x: i32(0), y: i32(0), z: i32(0) }),
})
export const Vec4i = Object.assign(vec4i, math(4, "i32", vec4i).common, {
    component: component({ x: i32(0), y: i32(0), z: i32(0), w: i32(0) }),
})
