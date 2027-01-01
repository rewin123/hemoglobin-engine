import { decode, encode, layout, type ComponentType, type Bundle, type ComponentData, type ComponentValue } from "./component.js"
import { Storage, load, type WasmSource } from "./wasm.js"
import {
    Commands, definition, entity, identity, Frame,
    type CommandBuffer, type Input, type Batch, type Entity, type Query, type System,
} from "./system.js"
import { runSchedule } from "./schedule.js"
import { snapshot, type ResourceData, type ResourceType, type ResourceValue } from "./resource.js"
import { WorkerPool } from "./pool.js"

export { resource, Res, ResMut, type Resource, type ResourceType, type ResourceData, type ResourceValue } from "./resource.js"
export { component, bundle, i32, u32, i64, u64, f32, f64, bool } from "./component.js"
export type { FieldDefault } from "./fields.js"
export type { Bundle, Component, ComponentData, ComponentType, ComponentValue } from "./component.js"
export type { WasmSource } from "./wasm.js"
export {
    Commands, type CommandBuffer, Entity, Mut, Query, With, Without, Added, Changed, Removed,
    entity, mut, query, system, type QueryFilter, type Rows, type System,
} from "./system.js"
export { Schedule } from "./schedule.js"
export {
    App, PreStartup, Startup, PostStartup, First, PreUpdate, Update, PostUpdate, Last, Extract, Render, Present,
    plugin, type Plugin, type Stage,
} from "./app.js"

export {
    Transform, Mesh, Material, Visibility, Camera, Light, LightKind, RenderPlugin, getRenderFrame, getRenderBackend, setRenderBackend,
    type RenderBackend, type RenderFrame,
} from "./render.js"

function prepare(items: Bundle[]) {
    return items.flat().map(({ component, fields }) => ({ component, data: encode(component, [fields], 1) }))
}

export class World {
    readonly #resources = new Map<ResourceType, Readonly<ResourceValue["fields"]>>()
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
        this.#resources.clear()
        this.#storage = undefined
        this.#entities = []
    }

    /** Insert or replace the sole value of this type in this world. */
    insertResource({ resource, fields }: ResourceValue): void {
        this.#idle()
        this.#resources.set(resource, snapshot(resource, fields))
    }

    hasResource(type: ResourceType): boolean {
        this.#idle()
        return this.#resources.has(type)
    }

    getResource<T extends ResourceType>(type: T): Readonly<ResourceData<T>> | undefined {
        this.#idle()
        return this.#resources.get(type) as Readonly<ResourceData<T>> | undefined
    }

    removeResource<T extends ResourceType>(type: T): Readonly<ResourceData<T>> | undefined {
        const value = this.getResource(type)
        this.#resources.delete(type)
        return value
    }

    /** Advance every observer to the world's current revision. */
    clearTrackers() {
        this.#baseline = this.#idle().revision()
        this.#seen = new WeakMap()
    }

    alive(e: Entity): boolean {
        return !!e && this.#entities[e.index] === e
    }

    spawn(...items: Bundle[]): Entity {
        return this.#spawn(this.#idle(), prepare(items))
    }

    #spawn(storage: Storage, components: ReturnType<typeof prepare>): Entity {
        const slot = storage.spawn()
        const slots = Uint32Array.of(slot)
        try {
            for (const { component, data } of components) storage.write(component, slots, data)
        } catch (error) {
            storage.despawn(slot)
            throw error
        }
        const token = Object.freeze({ index: slot, [identity]: true as const })
        this.#entities[slot] = token
        return token
    }

    despawn(e: Entity): boolean {
        return this.#despawn(this.#idle(), e)
    }

    #despawn(storage: Storage, e: Entity): boolean {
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

    /** Publish edits and queued commands after the callback succeeds and its data validates. */
    runSystem<R>(spec: System<R> & (Extract<R, PromiseLike<unknown>> extends never ? unknown : never)): R {
        this.#idle()
        const frame = this.#current = new Frame([], this.#entities)
        try {
            const inputs = this.#inputs(spec, frame)
            const result = spec[definition].run(...this.#bind(frame, inputs))
            if (result && typeof (result as { then?: unknown }).then === "function") {
                throw new TypeError("Systems must be synchronous")
            }
            this.#publish(frame, spec, inputs)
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
        const { names, run, remote } = job[definition]
        const frame = new Frame([], this.#entities)
        try {
            const batches = this.#inputs(job, frame)
            if (remote) {
                const schemas = frame.types.map(type => type.schema)
                const result = await this.#workers.run({ remote, schemas, batches, names })
                if ("error" in result) throw new Error(result.error)
                for (const [type, rows] of result.changes) frame.changes.set(frame.types[type], rows)
                for (const [i, fields] of result.resources) {
                    const batch = batches[i]
                    if (!batch || !("fields" in batch) || !batch.write) throw new Error("Unexpected resource write")
                    batch.fields = fields
                }
            } else {
                await run(...this.#bind(frame, batches))
            }
            this.#publish(frame, job, batches)
        } finally {
            frame.end()
        }
    }

    #inputs(job: System, frame: Frame): Input[] {
        const { params, id, names } = job[definition]
        return params.map((p, i) => {
            if (p === Commands) return null
            if (!("resource" in p)) return this.#batch(p, frame, id)
            const value = this.#resources.get(p.resource)
            if (!value) throw new Error("Missing resource for parameter " + (names?.[i] ?? i))
            return { fields: p.write ? { ...value } : value, schema: p.resource.schema, write: p.write }
        })
    }

    #bind(frame: Frame, inputs: Input[]) {
        return inputs.map(input => frame.bind(input, input === null ? this.#commands(frame) : undefined))
    }

    #commands(frame: Frame): CommandBuffer {
        const storage = this.#open()
        return {
            spawn: (...items) => {
                const prepared = prepare(items)
                frame.enqueue(() => this.#spawn(storage, prepared))
            },
            insert: (e, ...items) => {
                const prepared = prepare(items)
                frame.enqueue(() => {
                    if (!this.alive(e)) return
                    const slots = Uint32Array.of(e.index)
                    for (const { component, data } of prepared) storage.write(component, slots, data)
                })
            },
            remove: (e, type) => {
                layout(type)
                frame.enqueue(() => {
                    if (this.alive(e)) storage.remove(e.index, type)
                })
            },
            despawn: e => frame.enqueue(() => this.#despawn(storage, e)),
        }
    }

    #publish(frame: Frame, job: System, inputs: Input[]) {
        // Validate all resource and component writes before publishing either.
        const { id, params } = job[definition]
        const resources = new Map<ResourceType, Readonly<ResourceValue["fields"]>>()
        for (const [i, input] of inputs.entries()) {
            const p = params[i]
            if (p !== Commands && "resource" in p && input && "fields" in input && input.write) {
                resources.set(p.resource, snapshot(p.resource, input.fields))
            }
        }
        const batches = Array.from(frame.changes, ([type, rows]) => ({
            type, slots: Uint32Array.from(rows.keys()), data: encode(type, rows.values(), rows.size),
        }))
        const storage = this.#open()
        for (const batch of batches) storage.write(batch.type, batch.slots, batch.data)
        for (const [type, fields] of resources) this.#resources.set(type, fields)
        if (params.some(p => p !== Commands && "changes" in p && p.changes.length)) this.#seen.set(id, storage.revision())
        for (const apply of frame.pending) apply()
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
