// The public shorthand accepts both u32 and u32(0). Keep the wire schema
// as simple strings so it can also be compared across worker modules.
export type Scalar = "i32" | "u32" | "i64" | "u64" | "f32" | "f64" | "bool"
export type Schema = Readonly<Record<string, Scalar>>
export type Value<T extends Scalar> = T extends "bool" ? boolean : T extends "i64" | "u64" ? bigint : number
export type Fields<S extends Schema> = { -readonly [K in keyof S]: Value<S[K]> }

export type FieldDefault<K extends Scalar> = { readonly kind: K; readonly initial: Value<K> }
function scalar<K extends Scalar>(kind: K) {
    const field = (initial: Value<K>): FieldDefault<K> => Object.freeze({ kind, initial })
    return Object.freeze(Object.assign(field, { kind }))
}
export const i32 = scalar("i32"), u32 = scalar("u32"), i64 = scalar("i64"), u64 = scalar("u64")
export const f32 = scalar("f32"), f64 = scalar("f64"), bool = scalar("bool")

export type Spec = Readonly<Record<string, Scalar | { readonly kind: Scalar }>>
export type SchemaOf<S extends Spec> = {
    [K in keyof S]: S[K] extends { readonly kind: infer T extends Scalar } ? T : S[K] & Scalar
}
type RequiredKeys<S extends Spec> = {
    [K in keyof S]: S[K] extends FieldDefault<Scalar> ? never : K
}[keyof S]
export type Init<S extends Spec, AllDefaults extends boolean, F = Fields<SchemaOf<S>>> =
    AllDefaults extends true ? [fields?: Partial<F>] : RequiredKeys<S> extends never
    ? [fields?: Partial<F>]
    : [fields: Partial<F> & Pick<F, RequiredKeys<S> & keyof F>]

export function normalize(spec: Spec) {
    const schema: Record<string, Scalar> = Object.create(null)
    const initial: Record<string, number | boolean | bigint> = Object.create(null)
    for (const [key, field] of Object.entries(spec)) {
        if (typeof field === "string") schema[key] = field
        else {
            schema[key] = field.kind
            if ("initial" in field) initial[key] = (field as FieldDefault<Scalar>).initial
        }
    }
    return { schema: Object.freeze(schema), initial }
}
