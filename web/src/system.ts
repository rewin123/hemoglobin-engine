import { decode, layout, type ComponentType, type ComponentData, type Data } from "./component.js"

export const entity = Symbol("entity")
export const identity = Symbol("entity identity")
/** Keep this object as the handle. The numerical index can be reused after despawn. */
export type Entity = { readonly index: number; readonly [identity]: true }
type Write<C extends ComponentType = ComponentType> = { readonly write: C }
type Term = ComponentType | Write | typeof entity
type Item<T> = T extends typeof entity ? Entity :
    T extends Write<infer C> ? ComponentData<C> :
    T extends ComponentType ? Readonly<ComponentData<T>> : never

export function mut<C extends ComponentType>(type: C): Write<C> {
    layout(type)
    return Object.freeze({ write: type })
}

export type ChangeFilter = Readonly<{ kind: "added" | "changed" | "removed"; type: ComponentType }>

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

export function query<const T extends readonly Term[]>(...terms: T): Query<T> {
    const required = new Set<ComponentType>()
    for (const term of terms) {
        if (term === entity) continue
        const type = "write" in term ? term.write : term
        layout(type)
        if (required.has(type)) throw new TypeError("Duplicate component in query")
        required.add(type)
    }
    return descriptor(Object.freeze(terms), [...required], [])
}

type Row<T extends readonly Term[]> = { [K in keyof T]: Item<T[K]> }
export type Rows<Q extends Query> = Iterable<Row<Q["terms"]>>
type Arguments<Q extends readonly Query[]> = { [K in keyof Q]: Rows<Q[K]> }

export const definition = Symbol("system")
type Callback<R> = (...rows: Iterable<unknown[]>[]) => R
export type Remote = { readonly url: string; readonly name: string }
interface Definition<R> {
    readonly id: object
    readonly queries: readonly Query[]
    readonly run: Callback<R>
    readonly predecessors: readonly object[]
    readonly successors: readonly object[]
    readonly remote?: Remote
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
        inWorker: (url: string | URL, name: string) => configure({
            ...spec, remote: Object.freeze({ url: new URL(url).href, name }),
        }),
    })
}

/** Each query supplies one iterable, including when there are no matching entities. */
export function system<const Q extends readonly Query[], R>(
    ...args: [...Q, (...rows: Arguments<Q>) => R]
): System<R> {
    const run = args.pop()
    if (typeof run !== "function") throw new TypeError("Expected a system callback")
    return configure({
        id: Object.freeze({}), queries: Object.freeze(args as Query[]), run: run as Callback<R>,
        predecessors: Object.freeze([]), successors: Object.freeze([]),
    })
}

// A frame only contains copies from WASM. Type indices are local to the job,
// so even components with identical field schemas remain distinct.
export interface Batch {
    slots: Uint32Array
    columns: ({ type: number; write: boolean; data: DataView } | null)[]
}
export type Changes = Map<ComponentType, Map<number, Data>>

export class Frame {
    readonly changes: Changes = new Map()
    #active = true
    constructor(readonly types: ComponentType[], readonly entities: (Entity | undefined)[]) {}

    end() { this.#active = false }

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
                        if (!column.write) return Object.freeze(pending ? { ...pending } : decode(type, column.data, i))
                        if (pending) return pending
                        const value = decode(type, column.data, i)
                        if (!changes.has(type)) changes.set(type, new Map())
                        changes.get(type)!.set(slot, value)
                        return value
                    })
                }
            },
        }
    }
}
