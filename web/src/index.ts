import { decode, encode, layout, type ComponentType, type ComponentData, type ComponentValue, type Data } from "./component.js"
import { Storage, load, type WasmSource } from "./wasm.js"

export { component, i32, u32, i64, u64, f32, f64, bool } from "./component.js"
export type { Component, ComponentData, ComponentType, ComponentValue } from "./component.js"
export type { WasmSource } from "./wasm.js"

export const entity = Symbol("entity")
const identity = Symbol("entity identity")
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

export interface Query<T extends readonly Term[] = readonly Term[]> {
    readonly terms: T
    readonly required: readonly ComponentType[]
    readonly excluded: readonly ComponentType[]
    with(...types: ComponentType[]): Query<T>
    without(...types: ComponentType[]): Query<T>
}

function descriptor<T extends readonly Term[]>(terms: T, required: ComponentType[], excluded: ComponentType[]): Query<T> {
    return Object.freeze({
        terms, required: Object.freeze(required), excluded: Object.freeze(excluded),
        with: (...types: ComponentType[]) => descriptor(terms, [...required, ...types], excluded),
        without: (...types: ComponentType[]) => descriptor(terms, required, [...excluded, ...types]),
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
const execute = Symbol("execute")
export interface System<R> {
    readonly [execute]: (select: (q: Query) => Iterable<unknown[]>) => R
}

/** Pass one iterable per query to a synchronous callback, including on an empty world. */
export function system<const Q extends readonly Query[], R>(
    ...args: [...Q, (...rows: Arguments<Q>) => R]
): System<R> {
    const run = args.pop()
    if (typeof run !== "function") throw new TypeError("Expected a system callback")
    const queries = args as Query[]
    return Object.freeze({
        [execute](select: (q: Query) => Iterable<unknown[]>) {
            return run(...queries.map(select) as unknown as Arguments<Q>)
        },
    })
}

type Changes = Map<ComponentType, Map<number, Data>>

export class World {
    #storage?: Storage
    #entities: (Entity | undefined)[] = []
    #changes?: Changes

    constructor(module: WebAssembly.Module) {
        this.#storage = new Storage(module)
    }

    #open() {
        if (!this.#storage) throw new Error("World is closed")
        return this.#storage
    }

    #idle() {
        if (this.#changes) throw new Error("Operation not allowed during a system")
        return this.#open()
    }

    close() {
        if (!this.#storage) return
        this.#idle().close()
        this.#storage = undefined
        this.#entities = []
    }

    alive(e: Entity): boolean {
        return !!e && this.#entities[e.index] === e
    }

    spawn(...components: ComponentValue[]): Entity {
        const storage = this.#idle()
        const data = components.map(({ component, fields }) => encode(component, [fields], 1))
        const slot = storage.spawn()
        const slots = Uint32Array.of(slot)
        try {
            components.forEach(({ component }, i) => storage.write(component, slots, data[i]))
        } catch (error) {
            storage.despawn(slot)
            throw error
        }
        const token = Object.freeze({ index: slot, [identity]: true as const })
        this.#entities[slot] = token
        return token
    }

    despawn(e: Entity): boolean {
        const storage = this.#idle()
        if (!this.alive(e) || !storage.despawn(e.index)) return false
        this.#entities[e.index] = undefined
        return true
    }

    insert(e: Entity, { component, fields }: ComponentValue): boolean {
        const storage = this.#idle()
        if (!this.alive(e)) return false
        storage.write(component, Uint32Array.of(e.index), encode(component, [fields], 1))
        return true
    }

    get<C extends ComponentType>(e: Entity, type: C): Readonly<ComponentData<C>> | undefined {
        const storage = this.#open()
        if (!this.alive(e)) return undefined
        const current = this.#changes?.get(type)?.get(e.index)
        if (current) return Object.freeze({ ...current }) as Readonly<ComponentData<C>>
        const view = storage.read(type, Uint32Array.of(e.index))
        if (!view) return undefined
        return Object.freeze(decode(type, view, 0)) as Readonly<ComponentData<C>>
    }

    remove<C extends ComponentType>(e: Entity, type: C): Readonly<ComponentData<C>> | undefined {
        const storage = this.#idle()
        const old = this.get(e, type)
        if (old && storage.remove(e.index, type)) return old
        return undefined
    }

    /** Publish component edits together after the callback returns and all values validate. */
    runSystem<R>(spec: System<R> & (Extract<R, PromiseLike<unknown>> extends never ? unknown : never)): R {
        const storage = this.#idle()
        const changes: Changes = new Map()
        this.#changes = changes
        try {
            const result = spec[execute](q => this.#rows(q, changes))
            if (result && typeof (result as { then?: unknown }).then === "function") {
                throw new TypeError("Systems must be synchronous")
            }
            // Validate every pending write before publishing any component.
            const batches = Array.from(changes, ([type, rows]) => ({
                type, slots: Uint32Array.from(rows.keys()), data: encode(type, rows.values(), rows.size),
            }))
            for (const batch of batches) storage.write(batch.type, batch.slots, batch.data)
            return result
        } finally {
            this.#changes = undefined
        }
    }

    #rows(q: Query, changes: Changes): Iterable<unknown[]> {
        const active = () => this.#changes === changes
        const entities = this.#entities
        const storage = this.#open()
        const slots = storage.select(q.required, q.excluded, entities.length)
        const columns = q.terms.map(term => {
            if (term === entity) return (slot: number) => entities[slot]
            const write = "write" in term
            const type = write ? term.write : term
            const data = storage.read(type, slots)
            if (!data) throw new Error("Missing component in a matching row")
            return (slot: number, index: number) => {
                const pending = changes.get(type)?.get(slot)
                if (!write) return Object.freeze(pending ? { ...pending } : decode(type, data, index))
                if (pending) return pending
                const value = decode(type, data, index)
                if (!changes.has(type)) changes.set(type, new Map())
                changes.get(type)!.set(slot, value)
                return value
            }
        })
        return {
            *[Symbol.iterator]() {
                for (let i = 0; ; i++) {
                    if (!active()) throw new Error("Query used outside its system")
                    if (i === slots.length) return
                    yield columns.map(column => column(slots[i], i))
                }
            },
        }
    }
}

/** Load the packaged WASM by default. Call world.close() when the world is no longer needed. */
export async function createWorld(source?: WasmSource): Promise<World> {
    return new World(await load(source))
}
