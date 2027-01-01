import { normalize, type Fields, type Init, type Scalar, type Schema, type SchemaOf, type Spec } from "./fields.js"
export { i32, u32, i64, u64, f32, f64, bool } from "./fields.js"

// Schemas describe packed 32-bit words. 64-bit fields occupy two consecutive words.
const i32 = "i32", u32 = "u32", i64 = "i64", u64 = "u64"
const f32 = "f32", f64 = "f64", bool = "bool"

export type Data = Record<string, number | boolean | bigint>

const type = Symbol("component")
export interface ComponentType<S extends Schema = Schema> {
    readonly [type]: true
    readonly schema: S
}

export type ComponentValue = { readonly component: ComponentType; readonly fields: Data }
declare const rowType: unique symbol
export type ComponentData<C extends ComponentType> = C extends { readonly [rowType]: infer Row }
    ? Row : Fields<C["schema"]>
export type ReadComponent<C extends ComponentType> = {
    readonly [K in keyof ComponentData<C>]: Readonly<ComponentData<C>[K]>
}

// Preserve component identity and inference while giving a packed record a richer input and row API.
export type RowComponent<C extends ComponentType, Input, Row> = ComponentType<C["schema"]> &
    { readonly [rowType]: Row; (input?: Input): ComponentValue }
export function withRow<C extends ComponentType, Input, Row>(
    base: C, init: (input?: Input) => Data, row: (data: Data) => Row,
): RowComponent<C, Input, Row> {
    const create = (input?: Input): ComponentValue => ({ component: result, fields: init(input) })
    const result = Object.assign(create, base) as unknown as RowComponent<C, Input, Row>
    layouts.set(result, layout(base))
    views.set(result, row)
    return Object.freeze(result)
}
const views = new WeakMap<ComponentType, (data: Data) => unknown>()
export function asRow(type: ComponentType, data: Data): Data {
    const view = views.get(type)
    return view ? view(data) as Data : data
}

type Field = { key: string; kind: Scalar; offset: number }
const layouts = new WeakMap<ComponentType, { fields: Field[]; words: number }>()

export function layout(component: ComponentType) {
    const found = layouts.get(component)
    if (!found) throw new TypeError("Expected a component created with component()")
    return found
}

export type Component<S extends Spec, AllDefaults extends boolean = false> = ComponentType<SchemaOf<S>> & {
    (...args: Init<S, AllDefaults>): ComponentValue
}

export function component<const S extends Spec>(spec: S): Component<S>
export function component<const S extends Spec>(spec: S, defaults: Fields<SchemaOf<S>>): Component<S, true>
export function component(spec: Spec, defaults?: Data) {
    const { schema, initial } = normalize(spec)
    let words = 0
    const fields = Object.entries(schema).map(([key, kind]) => {
        if (![i32, u32, i64, u64, f32, f64, bool].includes(kind)) {
            throw new TypeError("Unsupported field type for " + key)
        }
        const offset = words * 4
        words += kind === f64 || kind === i64 || kind === u64 ? 2 : 1
        return { key, kind, offset }
    })
    if (defaults) Object.assign(initial, defaults)
    const create = (fields?: Data): ComponentValue => ({
        component: result, fields: { ...initial, ...fields },
    })
    const result = Object.assign(create, { schema, [type]: true as const })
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

export type Bundle = ComponentValue | readonly ComponentValue[]

/** Compose reusable lists without giving a bundle an entity or a component type. */
export function bundle<A extends unknown[]>(make: (...args: A) => readonly Bundle[]) {
    return (...args: A): readonly ComponentValue[] => make(...args).flat()
}
