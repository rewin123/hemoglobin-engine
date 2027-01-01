import { isRelation } from "./relations.js"
import { isResourceAccess, type ResourceAccess, type ResourceData, type ResourceType } from "./resource.js"
import type { NativeColumn } from "./native.js"
import type { Storage } from "./wasm.js"
import { asRow, decode, layout, type ReadComponent, type ComponentType, type ComponentData, type Data, type Bundle } from "./component.js"

export const entity = Symbol("entity")
export const Entity: typeof entity = entity
export const identity = Symbol("entity identity")
/** Keep this object as the handle. The numerical index can be reused after despawn. */
export type Entity = { readonly index: number; readonly [identity]: true }
type Write<C extends ComponentType = ComponentType> = { readonly write: C }
type Term = ComponentType | Write | typeof entity
type Item<T> = T extends typeof entity ? Entity :
    T extends Write<infer C> ? ComponentData<C> :
    T extends ComponentType ? ReadComponent<T> : never

export function mut<C extends ComponentType>(type: C): Write<C> {
    layout(type)
    if (isRelation(type)) throw new TypeError("Use setParent or removeParent to edit relationships")
    return Object.freeze({ write: type })
}

export const Mut = mut

export type ChangeFilter = Readonly<{ kind: "added" | "changed" | "removed"; type: ComponentType }>

const filterKind = Symbol("query filter")
/** Metadata-only condition created by Added, Changed, Removed, With or Without. */
export interface QueryFilter {
    readonly [filterKind]: ChangeFilter["kind"] | "with" | "without"
    readonly type: ComponentType
}
type Part = Term | QueryFilter

function marker(kind: QueryFilter[typeof filterKind]) {
    return (type: ComponentType): QueryFilter => {
        layout(type)
        return Object.freeze({ [filterKind]: kind, type })
    }
}

export const Added = marker("added")
export const Changed = marker("changed")
export const Removed = marker("removed")
export const With = marker("with")
export const Without = marker("without")

// Preserve column order and mutability, including when filters occur between
// data terms. A variable-length spread retains its possible data types.
type DataTerms<T extends readonly Part[], Out extends readonly Term[] = readonly []> =
    T extends readonly [infer Head extends Part, ...infer Tail extends Part[]]
        ? Head extends Term ? DataTerms<Tail, readonly [...Out, Head]> : DataTerms<Tail, Out>
        : T extends readonly [] ? Out : readonly [...Out, ...Extract<T[number], Term>[]]

export interface Query<T extends readonly Term[] = readonly Term[]> {
    readonly terms: T
    readonly required: readonly ComponentType[]
    readonly excluded: readonly ComponentType[]
    readonly changes: readonly ChangeFilter[]
    added(...types: ComponentType[]): Query<T>
    changed(...types: ComponentType[]): Query<T>
    removed(...types: ComponentType[]): Query<T>
    with(...types: ComponentType[]): Query<T>
    without(...types: ComponentType[]): Query<T>
}

function descriptor<T extends readonly Term[]>(
    terms: T, required: ComponentType[], excluded: ComponentType[], changes: ChangeFilter[] = [],
): Query<T> {
    function filter(kind: ChangeFilter["kind"], types: ComponentType[]) {
        const extra = types.map(type => {
            layout(type)
            return Object.freeze({ kind, type })
        })
        return descriptor(terms, required, excluded, [...changes, ...extra])
    }
    return Object.freeze({
        terms, required: Object.freeze(required), excluded: Object.freeze(excluded), changes: Object.freeze(changes),
        added: (...types: ComponentType[]) => filter("added", types),
        changed: (...types: ComponentType[]) => filter("changed", types),
        removed: (...types: ComponentType[]) => filter("removed", types),
        with: (...types: ComponentType[]) => descriptor(terms, [...required, ...types], excluded, changes),
        without: (...types: ComponentType[]) => descriptor(terms, required, [...excluded, ...types], changes),
    })
}

export function query<const T extends readonly Term[]>(...terms: T): Query<T>
export function query<const T extends readonly Part[]>(...parts: T): Query<DataTerms<T>>
export function query(...parts: Part[]): Query {
    const terms: Term[] = []
    const data = new Set<ComponentType>()
    const required = new Set<ComponentType>()
    const excluded: ComponentType[] = []
    const changes: ChangeFilter[] = []
    for (const part of parts) {
        if (part === entity) {
            terms.push(part)
        } else if (filterKind in part) {
            const kind = part[filterKind]
            if (kind === "with") required.add(part.type)
            else if (kind === "without") excluded.push(part.type)
            else changes.push(Object.freeze({ kind, type: part.type }))
        } else {
            const type = "write" in part ? part.write : part
            layout(type)
            if (data.has(type)) throw new TypeError("Duplicate component in query")
            data.add(type)
            required.add(type)
            terms.push(part)
        }
    }
    return descriptor(Object.freeze(terms), [...required], excluded, changes)
}

export const Query = query

type Row<T extends readonly Term[]> = { [K in keyof T]: Item<T[K]> }
export type Rows<Q extends Query> = Iterable<Row<Q["terms"]>>
export const Commands = Symbol("commands")
/** Internal bulk output for exclusive engine systems. */
export const insertRows = Symbol("insertRows")
export interface CommandBuffer {
    spawn(...items: Bundle[]): void
    insert(entity: Entity, ...items: Bundle[]): void
    remove(entity: Entity, type: ComponentType): void
    despawn(entity: Entity): void
    setParent(child: Entity, parent: Entity): void
    removeParent(child: Entity): void
    [insertRows](type: ComponentType, rows: Map<number, Data>): void
}
type Param = Query | ResourceAccess | typeof Commands
type Bound<P extends Param> = P extends Query ? Rows<P> :
    P extends ResourceAccess<infer T, infer W>
        ? W extends true ? ResourceData<T> : Readonly<ResourceData<T>>
        : CommandBuffer
type Arguments<Q extends readonly Param[]> = { [K in keyof Q]: Bound<Q[K]> }

export const definition = Symbol("system")
type Callback<R> = (...args: unknown[]) => R
export type Remote = { readonly url: string; readonly name: string }
interface Definition<R> {
    readonly id: object
    readonly params: readonly Param[]
    readonly names?: readonly string[]
    readonly run: Callback<R>
    readonly predecessors: readonly object[]
    readonly successors: readonly object[]
    readonly remote?: Remote
    readonly native?: (storage: Storage, resources: ReadonlyMap<ResourceType, Readonly<Data>>) => R
}
export interface System<R = unknown> {
    readonly [definition]: Definition<R>
    after(other: System): System<R>
    before(other: System): System<R>
    /** The ES module must export this system under the given name. */
    inWorker(url: string | URL, name: string): System<R>
}

function configure<R>(spec: Definition<R>): System<R> {
    Object.freeze(spec)
    return Object.freeze({
        [definition]: spec,
        after: (other: System) => configure({
            ...spec, predecessors: Object.freeze([...spec.predecessors, other[definition].id]),
        }),
        before: (other: System) => configure({
            ...spec, successors: Object.freeze([...spec.successors, other[definition].id]),
        }),
        inWorker: (url: string | URL, name: string) => {
            if (spec.native) throw new TypeError("Native systems require the owning thread")
            if (spec.params.includes(Commands)) throw new TypeError("Commands require the owning thread")
            return configure({ ...spec, remote: Object.freeze({ url: new URL(url).href, name }) })
        },
    })
}

function isQuery(value: unknown): value is Query {
    if (!value || typeof value !== "object") return false
    const q = value as Partial<Query>
    return Array.isArray(q.terms) && Array.isArray(q.required) && Array.isArray(q.excluded) && Array.isArray(q.changes)
}

function isParam(value: unknown): value is Param {
    return value === Commands || isQuery(value) || isResourceAccess(value)
}

/** Bind named queries, resources and commands in one typed argument. */
export function system<const Q extends Record<string, Param>, R>(
    queries: Q, run: (rows: { readonly [K in keyof Q]: Bound<Q[K]> }) => R,
): System<R>
/** Positional parameters support the same descriptors as named parameters. */
export function system<const Q extends readonly Param[], R>(
    ...args: [...Q, (...rows: Arguments<Q>) => R]
): System<R>
export function system<R>(...args: unknown[]): System<R> {
    const callback = args.pop()
    if (typeof callback !== "function") throw new TypeError("Expected a system callback")

    // Normalize once at declaration time. The scheduler always sees the full
    // query list, and only the callback boundary needs to know the names.
    let names: readonly string[] | undefined
    let run = callback as Callback<R>
    if (args.length === 1 && !isParam(args[0])) {
        const input = args[0]
        if (!input || typeof input !== "object" || Array.isArray(input)) {
            throw new TypeError("Expected a query or a named query object")
        }
        const entries = Object.entries(input)
        const keys = Object.freeze(entries.map(([key]) => key))
        names = keys
        args = entries.map(([, q]) => q)
        run = (...rows) => callback(Object.fromEntries(keys.map((key, i) => [key, rows[i]])))
    }
    if (!args.every(isParam)) throw new TypeError("Expected a query, resource or Commands for each system parameter")
    const resources = new Map<ResourceType, boolean>()
    for (const p of args) {
        if (!isResourceAccess(p)) continue
        if (resources.has(p.resource) && (p.write || resources.get(p.resource))) {
            throw new TypeError("A mutable resource must be requested only once per system")
        }
        resources.set(p.resource, p.write)
    }
    return configure({
        id: Object.freeze({}), params: Object.freeze(args), names, run,
        predecessors: Object.freeze([]), successors: Object.freeze([]),
    })
}

// Native jobs declare access for scheduling, then execute inside the owning
// WASM instance. No query preparation or JS iteration is needed.
export function nativeSystem(params: Param[], run: NonNullable<Definition<void>["native"]>): System<void> {
    return configure<void>({
        id: Object.freeze({}), params: Object.freeze(params), native: run,
        run() { throw new Error("Expected a native system") },
        predecessors: Object.freeze([]), successors: Object.freeze([]),
    })
}

// Type indices are local to the job, even for identical layouts.
export interface Batch {
    slots: Uint32Array
    columns: ({ type: number; write: boolean; data: DataView | NativeColumn } | null)[]
}
export type ResourceInput = { fields: Data; schema: ResourceType["schema"]; write: boolean }
export type Input = Batch | ResourceInput | null
export type Changes = Map<ComponentType, Map<number, Data>>

export class Frame {
    readonly changes: Changes = new Map()
    readonly pending: (() => void)[] = []
    #active = true
    constructor(readonly types: ComponentType[], readonly entities: (Entity | undefined)[]) {}

    end() {
        this.#active = false
        this.pending.length = 0
    }

    enqueue(command: () => void) {
        if (!this.#active) throw new Error("Commands used outside their system")
        this.pending.push(command)
    }

    bind(input: Input, commands?: CommandBuffer) {
        if (!input) return commands
        if ("fields" in input) return input.write ? input.fields : Object.freeze(input.fields)
        return this.rows(input)
    }

    rows({ slots, columns }: Batch): Iterable<unknown[]> {
        const { changes, types, entities } = this
        const active = () => this.#active
        return {
            *[Symbol.iterator]() {
                for (let i = 0; ; i++) {
                    if (!active()) throw new Error("Query used outside its system")
                    if (i === slots.length) return
                    const slot = slots[i]
                    yield columns.map(column => {
                        if (!column) return entities[slot] ??= Object.freeze({ index: slot, [identity]: true as const })
                        const type = types[column.type]
                        const pending = changes.get(type)?.get(slot)
                        if (column.write && pending) return pending
                        const raw = pending ? { ...pending } : column.data instanceof DataView
                            ? decode(type, column.data, i) : column.data.read(slot)
                        if (!raw) throw new Error("Missing component in a matching row")
                        const value = asRow(type, raw)
                        if (!column.write) return Object.freeze(value)
                        if (!(column.data instanceof DataView)) Object.seal(value)
                        if (!changes.has(type)) changes.set(type, new Map())
                        changes.get(type)!.set(slot, value)
                        return value
                    })
                }
            },
        }
    }
}
