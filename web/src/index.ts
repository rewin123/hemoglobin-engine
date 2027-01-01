import { ChildOf, Children, Relations, isRelation, target } from "./relations.js"
import { nativeId, validateNative } from "./native.js"
import { asRow, decode, encode, layout, type ReadComponent, type ComponentType, type Bundle, type ComponentValue } from "./component.js"
import { Storage, load, type WasmSource } from "./wasm.js"
import {
    Commands, definition, entity, identity, Frame, insertRows,
    type CommandBuffer, type Input, type Batch, type Entity, type Query, type System,
} from "./system.js"
import { runSchedule } from "./schedule.js"
import { snapshot, type ResourceData, type ResourceType, type ResourceValue } from "./resource.js"
import { WorkerPool } from "./pool.js"

export { LinearVelocity, LinearVelocity as LinearVolcity, LinearRotation, type Quat } from "./native.js"
export { Vec2, Vec2i, Vec3, Vec3i, Vec4, Vec4i } from "./vectors.js"
export { BloodGroup, bloodSystem, type BloodProgram } from "./blood.js"
export { ChildOf, ChildOf as Parent, Children } from "./relations.js"
export { GlobalTransform, HierarchyPlugin, propagateTransforms, transformPoint } from "./hierarchy.js"
export { DeltaTime, linearMotion } from "./motion.js"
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

function prepareOne({ component, fields }: ComponentValue) {
    if (component === ChildOf) return { parent: target(fields) }
    if (component === Children) throw new TypeError("Children is maintained by the world")
    if (nativeId(component) < 0) return { component, data: encode(component, [fields], 1) }
    const data = { ...fields }
    validateNative(component, data)
    return { component, data }
}

function prepare(items: Bundle[]) {
    return items.flat().map(prepareOne)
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
    readonly #relations = new Relations(e => this.alive(e))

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
        this.#relations.clear()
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

    parent(child: Entity) { return this.#relations.parent(child) }
    children(parent: Entity) { return this.#relations.children(parent) }
    setParent(child: Entity, parent: Entity) {
        return this.#relations.setParent(this.#idle(), child, parent)
    }
    removeParent(child: Entity) {
        return this.#relations.remove(this.#idle(), child, ChildOf)
    }

    spawn(...items: Bundle[]): Entity {
        return this.#spawn(this.#idle(), prepare(items))
    }

    #spawn(storage: Storage, components: ReturnType<typeof prepare>): Entity {
        const slot = storage.spawn()
        let parent: Entity | undefined
        try {
            for (const item of components) {
                if (item.parent) parent = item.parent
                else storage.insert(item.component, slot, item.data)
            }
        } catch (error) {
            storage.despawn(slot)
            throw error
        }
        const token = Object.freeze({ index: slot, [identity]: true as const })
        this.#entities[slot] = token
        if (parent) this.#relations.setParent(storage, token, parent)
        return token
    }

    despawn(e: Entity): boolean {
        return this.#despawn(this.#idle(), e)
    }

    #despawn(storage: Storage, e: Entity): boolean {
        if (!this.alive(e) || !storage.despawn(e.index)) return false
        this.#relations.despawned(storage, e)
        this.#entities[e.index] = undefined
        return true
    }

    insert(e: Entity, value: ComponentValue): boolean {
        const storage = this.#idle()
        if (!this.alive(e)) return false
        const item = prepareOne(value)
        if (item.parent) return this.#relations.setParent(storage, e, item.parent)
        storage.insert(item.component, e.index, item.data)
        return true
    }

    get<C extends ComponentType>(e: Entity, type: C): ReadComponent<C> | undefined {
        const storage = this.#open()
        if (!this.alive(e)) return undefined
        if (this.#scheduled) throw new Error("Use a declared query during a schedule")
        const current = this.#current?.changes.get(type)?.get(e.index)
        if (current) return Object.freeze(asRow(type, { ...current })) as unknown as ReadComponent<C>
        const view = storage.read(type, Uint32Array.of(e.index))
        const value = view instanceof DataView ? decode(type, view, 0) : view?.read(e.index)
        return value && Object.freeze(asRow(type, value)) as unknown as ReadComponent<C>
    }

    remove<C extends ComponentType>(e: Entity, type: C): ReadComponent<C> | undefined {
        const storage = this.#idle()
        const old = this.get(e, type)
        if (old && this.#relations.remove(storage, e, type)) return old
        return undefined
    }

    /** Publish edits and queued commands after the callback succeeds and its data validates. */
    runSystem<R>(spec: System<R> & (Extract<R, PromiseLike<unknown>> extends never ? unknown : never)): R {
        const storage = this.#idle()
        const native = spec[definition].native
        if (native) return native(storage, this.#resources)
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
        const { names, run, remote, native } = job[definition]
        if (native) {
            native(this.#open(), this.#resources)
            return
        }
        const frame = new Frame([], this.#entities)
        try {
            const batches = this.#inputs(job, frame)
            if (remote) {
                const schemas = frame.types.map(type => type.schema)
                const result = await this.#workers.run({ remote, schemas, batches, names, nativeIds: frame.types.map(nativeId) })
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
            if (!("resource" in p)) return this.#batch(p, frame, id, !!job[definition].remote)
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
                    for (const item of prepared) {
                        if (item.parent) this.#relations.setParent(storage, e, item.parent)
                        else storage.insert(item.component, e.index, item.data)
                    }
                })
            },
            remove: (e, type) => {
                layout(type)
                frame.enqueue(() => this.#relations.remove(storage, e, type))
            },
            despawn: e => frame.enqueue(() => this.#despawn(storage, e)),
            setParent: (child, parent) => frame.enqueue(() => this.#relations.setParent(storage, child, parent)),
            removeParent: child => frame.enqueue(() => this.#relations.remove(storage, child, ChildOf)),
            [insertRows]: (type, rows) => frame.changes.set(type, rows),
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
        const storage = this.#open()
        const edits = Array.from(frame.changes, ([type, rows]) => {
            if (isRelation(type)) throw new TypeError("Relationship columns are read-only")
            if (nativeId(type) >= 0) {
                for (const data of rows.values()) validateNative(type, data)
                return () => storage.publish(type, rows)
            }
            const slots = Uint32Array.from(rows.keys()), data = encode(type, rows.values(), rows.size)
            return () => storage.write(type, slots, data)
        })
        for (const apply of edits) apply()
        for (const [type, fields] of resources) this.#resources.set(type, fields)
        if (params.some(p => p !== Commands && "changes" in p && p.changes.length)) this.#seen.set(id, storage.revision())
        for (const apply of frame.pending) apply()
    }

    #batch(q: Query, frame: Frame, id: object, remote: boolean): Batch {
        const storage = this.#open()
        const slots = storage.select(q, this.#entities.length, this.#seen.get(id) ?? this.#baseline)
        const columns = q.terms.map(term => {
            if (term === entity) return null
            const write = "write" in term
            const type = write ? term.write : term
            const data = storage.read(type, slots, remote)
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
