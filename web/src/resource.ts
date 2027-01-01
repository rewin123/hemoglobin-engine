import { component, decode, encode, type ComponentType, type Data } from "./component.js"
import { normalize, type Fields, type Init, type Schema, type SchemaOf, type Spec } from "./fields.js"

const codec = Symbol("resource codec")
export interface ResourceType<S extends Schema = Schema> {
    readonly [codec]: ComponentType<S>
    readonly schema: S
}
export type ResourceData<T extends ResourceType> = Fields<T["schema"]>
export type ResourceValue = { readonly resource: ResourceType; readonly fields: Data }

export type Resource<S extends Spec, AllDefaults extends boolean = false> = ResourceType<SchemaOf<S>> & {
    (...args: Init<S, AllDefaults>): ResourceValue
}

export function resource<const S extends Spec>(spec: S): Resource<S>
export function resource<const S extends Spec>(spec: S, defaults: Fields<SchemaOf<S>>): Resource<S, true>
export function resource(spec: Spec, defaults?: Data): ResourceType {
    const { schema, initial } = normalize(spec)
    if (defaults) Object.assign(initial, defaults)
    const create = (fields?: Data): ResourceValue => ({ resource: result, fields: { ...initial, ...fields } })
    const result = Object.assign(create, { schema, [codec]: component(schema) })
    return Object.freeze(result)
}

// Reuse the scalar codec, including f32 rounding and integer range checks.
// No component is registered with the world and no entity slot is reserved.
export function snapshot(type: ResourceType, fields: Data): Readonly<Data> {
    const layout = type?.[codec]
    if (!layout) throw new TypeError("Expected a resource value")
    const bytes = encode(layout, [fields], 1)
    return Object.freeze(decode(layout, new DataView(bytes.buffer), 0))
}

export type ResourceAccess<T extends ResourceType = ResourceType, W extends boolean = boolean> = {
    readonly resource: T
    readonly write: W
}
function access<T extends ResourceType, W extends boolean>(resource: T, write: W): ResourceAccess<T, W> {
    if (!resource?.[codec]) throw new TypeError("Expected a resource type")
    return Object.freeze({ resource, write })
}
export function Res<T extends ResourceType>(type: T) { return access(type, false) }
export function ResMut<T extends ResourceType>(type: T) { return access(type, true) }
export function isResourceAccess(value: unknown): value is ResourceAccess {
    if (!value || typeof value !== "object" || !("resource" in value) || !("write" in value)) return false
    return !!(value.resource as ResourceType)?.[codec] && typeof value.write === "boolean"
}
