// Schemas describe packed 32-bit words. 64-bit fields occupy two consecutive words.
export const i32 = "i32", u32 = "u32", i64 = "i64", u64 = "u64"
export const f32 = "f32", f64 = "f64", bool = "bool"

type Scalar = typeof i32 | typeof u32 | typeof i64 | typeof u64 | typeof f32 | typeof f64 | typeof bool
type Schema = Readonly<Record<string, Scalar>>
type Value<T extends Scalar> = T extends "bool" ? boolean : T extends "i64" | "u64" ? bigint : number
export type Fields<S extends Schema> = { -readonly [K in keyof S]: Value<S[K]> }
export type Data = Record<string, number | boolean | bigint>

const type = Symbol("component")
export interface ComponentType<S extends Schema = Schema> {
    readonly [type]: true
    readonly schema: S
}

export type Component<S extends Schema> = ComponentType<S> & {
    (fields: Fields<S>): ComponentValue
}
export type ComponentValue = { readonly component: ComponentType; readonly fields: Data }
export type ComponentData<C extends ComponentType> = Fields<C["schema"]>

type Field = { key: string; kind: Scalar; offset: number }
const layouts = new WeakMap<ComponentType, { fields: Field[]; words: number }>()

export function layout(component: ComponentType) {
    const found = layouts.get(component)
    if (!found) throw new TypeError("Expected a component created with component()")
    return found
}

export function component<const S extends Schema>(schema: S): Component<S>
export function component<const S extends Schema>(schema: S, defaults: Fields<S>):
    ComponentType<S> & ((fields?: Partial<Fields<S>>) => ComponentValue)
export function component<const S extends Schema>(schema: S, defaults?: Fields<S>) {
    let words = 0
    const fields = Object.entries(schema).map(([key, kind]) => {
        if (![i32, u32, i64, u64, f32, f64, bool].includes(kind)) {
            throw new TypeError("Unsupported field type for " + key)
        }
        const offset = words * 4
        words += kind === f64 || kind === i64 || kind === u64 ? 2 : 1
        return { key, kind, offset }
    })
    const initial = defaults && { ...defaults }
    const create = (fields?: Partial<Fields<S>>): ComponentValue => ({
        component: result, fields: { ...initial, ...fields } as Data,
    })
    const result = Object.assign(create, { schema: Object.freeze({ ...schema }), [type]: true as const })
    layouts.set(result, { fields, words })
    return Object.freeze(result)
}

function write(view: DataView, at: number, field: Field, value: Data[string]) {
    const { kind, key } = field
    switch (kind) {
        case bool:
            if (typeof value === "boolean") return view.setUint32(at, Number(value), true)
            break
        case i32:
        case u32:
            if (typeof value === "number" && Number.isInteger(value)) {
                if (kind === i32 && value >= -0x80000000 && value < 0x80000000) return view.setInt32(at, value, true)
                if (kind === u32 && value >= 0 && value <= 0xffffffff) return view.setUint32(at, value, true)
            }
            break
        case i64:
        case u64:
            if (typeof value === "bigint") {
                if (kind === i64 && BigInt.asIntN(64, value) === value) return view.setBigInt64(at, value, true)
                if (kind === u64 && BigInt.asUintN(64, value) === value) return view.setBigUint64(at, value, true)
            }
            break
        case f32:
        case f64:
            if (typeof value === "number" && Number.isFinite(value)) {
                if (kind === f64) return view.setFloat64(at, value, true)
                if (Number.isFinite(Math.fround(value))) return view.setFloat32(at, value, true)
            }
    }
    throw new TypeError("Expected " + kind + " for field " + key)
}

export function encode(component: ComponentType, rows: Iterable<Data>, count: number): Uint32Array {
    const { fields, words } = layout(component)
    const result = new Uint32Array(count * words)
    const view = new DataView(result.buffer)
    let base = 0
    for (const data of rows) {
        if (Object.keys(data).length !== fields.length) throw new TypeError("Unexpected component fields")
        for (const field of fields) {
            if (!Object.hasOwn(data, field.key)) throw new TypeError("Missing field " + field.key)
            write(view, base + field.offset, field, data[field.key])
        }
        base += words * 4
    }
    return result
}

function read(view: DataView, at: number, kind: Scalar) {
    switch (kind) {
        case bool: return view.getUint32(at, true) !== 0
        case i32: return view.getInt32(at, true)
        case u32: return view.getUint32(at, true)
        case i64: return view.getBigInt64(at, true)
        case u64: return view.getBigUint64(at, true)
        case f32: return view.getFloat32(at, true)
        case f64: return view.getFloat64(at, true)
    }
}

export function decode(component: ComponentType, view: DataView, index: number): Data {
    const { fields, words } = layout(component)
    const data: Data = Object.create(null)
    for (const { key, kind, offset } of fields) data[key] = read(view, index * words * 4 + offset, kind)
    return { ...data }
}
