import { component, u32, withRow, type ComponentType, type ComponentValue, type Data } from "./component.js"
import type { Entity } from "./system.js"
import type { Storage } from "./wasm.js"

// Keep the actual handle until the command is applied. A recycled slot by itself
// never authorizes an attachment, including inside a saved bundle.
const targets = new WeakMap<Data, Entity>()
const edge = withRow(component({ parentIndex: u32 }), (parent?: Entity) => {
    if (!parent) throw new TypeError("ChildOf requires a parent")
    const fields = { parentIndex: parent.index }
    targets.set(fields, parent)
    return fields
}, fields => ({ parentIndex: fields.parentIndex as number }))

export const ChildOf: ComponentType<typeof edge.schema> & ((parent: Entity) => ComponentValue) = edge

const reverse = component({ count: u32 })
export const Children: ComponentType<typeof reverse.schema> = reverse

export function target(fields: Data) {
    const parent = targets.get(fields)
    if (!parent) throw new TypeError("Use ChildOf(parent) to attach a child")
    return parent
}

export function isRelation(type: ComponentType) {
    return type === ChildOf || type === Children
}

/** Stable entity handles back the two packed, read-only query projections. */
export class Relations {
    readonly #parents = new Map<Entity, Entity>()
    readonly #children = new Map<Entity, Set<Entity>>()
    constructor(readonly alive: (entity: Entity) => boolean) {}

    clear() {
        this.#parents.clear()
        this.#children.clear()
    }

    parent(child: Entity) {
        return this.#parents.get(child)
    }

    children(parent: Entity): readonly Entity[] {
        return Object.freeze(Array.from(this.#children.get(parent) ?? []))
    }

    setParent(storage: Storage, child: Entity, parent: Entity) {
        if (child === parent || !this.alive(child) || !this.alive(parent)) return false
        if (this.parent(child) === parent) return true
        if (this.#children.has(child)) {
            for (let at = this.parent(parent); at; at = this.parent(at)) {
                if (at === child) return false
            }
        }
        this.#unlink(storage, child)
        const siblings = this.#children.get(parent) ?? new Set<Entity>()
        siblings.add(child)
        this.#children.set(parent, siblings)
        this.#parents.set(child, parent)
        storage.insert(ChildOf, child.index, Uint32Array.of(parent.index))
        storage.insert(Children, parent.index, Uint32Array.of(siblings.size))
        return true
    }

    #unlink(storage: Storage, child: Entity) {
        const parent = this.parent(child)
        if (!parent) return
        this.#parents.delete(child)
        const siblings = this.#children.get(parent)!
        siblings.delete(child)
        if (siblings.size) storage.insert(Children, parent.index, Uint32Array.of(siblings.size))
        else {
            this.#children.delete(parent)
            storage.remove(parent.index, Children)
        }
    }

    remove(storage: Storage, entity: Entity, type: ComponentType) {
        if (type === Children || !this.alive(entity)) return false
        if (type === ChildOf) this.#unlink(storage, entity)
        return storage.remove(entity.index, type)
    }

    // Called after storage has erased the entity's own components.
    despawned(storage: Storage, entity: Entity) {
        this.#unlink(storage, entity)
        for (const child of this.#children.get(entity) ?? []) {
            this.#parents.delete(child)
            storage.remove(child.index, ChildOf)
        }
        this.#children.delete(entity)
    }
}
