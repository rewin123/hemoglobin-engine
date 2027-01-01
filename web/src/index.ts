import { decode, encode, type ComponentType, type ComponentData, type ComponentValue } from "./component.js"
import { Storage, load, type WasmSource } from "./wasm.js"
import { definition, entity, identity, Frame, type Batch, type Entity, type Query, type System } from "./system.js"
import { runSchedule } from "./schedule.js"
import { WorkerPool } from "./pool.js"

export { component, i32, u32, i64, u64, f32, f64, bool } from "./component.js"
export type { Component, ComponentData, ComponentType, ComponentValue } from "./component.js"
export type { WasmSource } from "./wasm.js"
export {
    Entity, Mut, Query, With, Without, Added, Changed, Removed,
    entity, mut, query, system, type QueryFilter, type Rows, type System,
} from "./system.js"
export { Schedule } from "./schedule.js"
export {
    App, PreStartup, Startup, PostStartup, First, PreUpdate, Update, PostUpdate, Last, Extract, Render, Present,
    type Plugin, type Stage,
} from "./app.js"

export {
    Transform, Mesh, Material, Visibility, Camera, Light, LightKind, RenderPlugin, getRenderFrame, getRenderBackend, setRenderBackend,
    type RenderBackend, type RenderFrame,
} from "./render.js"

export class World {
    #storage?: Storage
    #entities: (Entity | undefined)[] = []
    #current?: Frame
    #scheduled = false
    #baseline = 0n
    #seen = new WeakMap<object, bigint>()
    readonly #workers = new WorkerPool()

    constructor(module: WebAssembly.Module) {
        this.#storage = new Storage(module)
    }

    #open() {
        if (!this.#storage) throw new Error("World is closed")
        return this.#storage
    }

    #idle() {
        if (this.#current || this.#scheduled) throw new Error("Operation not allowed during a system")
        return this.#open()
    }

    close() {
        if (!this.#storage) return
        this.#idle().close()
        this.#workers.close()
        this.#storage = undefined
        this.#entities = []
    }

    /** Advance every observer to the world's current revision. */
    clearTrackers() {
        this.#baseline = this.#idle().revision()
        this.#seen = new WeakMap()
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
        if (this.#scheduled) throw new Error("Use a declared query during a schedule")
        const current = this.#current?.changes.get(type)?.get(e.index)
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
        this.#idle()
        const frame = this.#current = new Frame([], this.#entities)
        try {
            const { queries, run } = spec[definition]
            const result = run(...queries.map(q => frame.rows(this.#batch(q, frame, spec[definition].id))))
            if (result && typeof (result as { then?: unknown }).then === "function") {
                throw new TypeError("Systems must be synchronous")
            }
            this.#publish(frame, spec)
            return result
        } finally {
            frame.end()
            this.#current = undefined
        }
    }

    async [runSchedule](dispatch: (start: (job: System) => Promise<void>) => Promise<void>) {
        this.#idle()
        this.#scheduled = true
        try {
            await dispatch(job => this.#execute(job))
        } finally {
            this.#scheduled = false
        }
    }

    async #execute(job: System) {
        const { queries, names, run, remote } = job[definition]
        const frame = new Frame([], this.#entities)
        try {
            const batches = queries.map(q => this.#batch(q, frame, job[definition].id))
            if (remote) {
                const schemas = frame.types.map(type => type.schema)
                const result = await this.#workers.run({ remote, schemas, batches, names })
                if ("error" in result) throw new Error(result.error)
                for (const [type, rows] of result.changes) frame.changes.set(frame.types[type], rows)
            } else {
                await run(...batches.map(batch => frame.rows(batch)))
            }
            this.#publish(frame, job)
        } finally {
            frame.end()
        }
    }

    #publish(frame: Frame, job: System) {
        // Validate every pending write before publishing any component.
        const batches = Array.from(frame.changes, ([type, rows]) => ({
            type, slots: Uint32Array.from(rows.keys()), data: encode(type, rows.values(), rows.size),
        }))
        const storage = this.#open()
        for (const batch of batches) storage.write(batch.type, batch.slots, batch.data)
        const { id, queries } = job[definition]
        if (queries.some(q => q.changes.length)) this.#seen.set(id, storage.revision())
    }

    #batch(q: Query, frame: Frame, id: object): Batch {
        const storage = this.#open()
        const slots = storage.select(q, this.#entities.length, this.#seen.get(id) ?? this.#baseline)
        const columns = q.terms.map(term => {
            if (term === entity) return null
            const write = "write" in term
            const type = write ? term.write : term
            const data = storage.read(type, slots)
            if (!data) throw new Error("Missing component in a matching row")
            let id = frame.types.indexOf(type)
            if (id < 0) id = frame.types.push(type) - 1
            return { type: id, write, data }
        })
        return { slots, columns }
    }
}

/** Load the packaged WASM by default. Call world.close() when the world is no longer needed. */
export async function createWorld(source?: WasmSource): Promise<World> {
    return new World(await load(source))
}
