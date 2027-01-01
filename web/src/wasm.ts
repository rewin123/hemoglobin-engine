import { nativeId, NativeColumn } from "./native.js"
import type { Query } from "./system.js"
import { encode, layout, type ComponentType, type Data } from "./component.js"

interface Engine {
    memory: WebAssembly.Memory
    __wasm_call_ctors?: () => void
    blood_alloc(bytes: number, align: number): number
    blood_free(ptr: number, bytes: number): void
    hb_new(): bigint
    hb_close(world: bigint): number
    hb_native_view(world: bigint, kind: number, info: number, length: number): boolean
    hb_native_insert(world: bigint, kind: number, slot: number): boolean
    hb_native_changed(world: bigint, kind: number, slots: number, n: number): boolean
    hb_linear_motion(world: bigint, seconds: number): void
    hb_register(world: bigint, words: number): number
    hb_spawn(world: bigint): number
    hb_despawn(world: bigint, slot: number): number
    hb_remove(world: bigint, slot: number, id: number): number
    hb_query(world: bigint, ids: number, n: number, required: number, out: number, capacity: number): number
    hb_revision(world: bigint): bigint
    hb_query_since(world: bigint, ids: number, n: number, required: number, filters: number, filterWords: number,
        since: bigint, out: number, capacity: number): number
    hb_read(world: bigint, id: number, slots: number, n: number, out: number, words: number): number
    hb_write(world: bigint, id: number, slots: number, n: number, values: number, words: number): number
}

export type WasmSource = URL | BufferSource | WebAssembly.Module

export async function load(source: WasmSource = new URL("./hb.wasm", import.meta.url)) {
    if (source instanceof WebAssembly.Module) return source
    if (!(source instanceof URL)) return WebAssembly.compile(source)
    if (source.protocol === "file:") {
        const { readFile } = await import("node:fs/promises")
        return WebAssembly.compile(await readFile(source))
    }
    const response = await fetch(source)
    if (!response.ok) throw new Error("Cannot load Hemoglobin WASM: " + response.status)
    return WebAssembly.compile(await response.arrayBuffer())
}

// Native columns live in the instance. The scratch buffer is only for slot
// metadata and dynamic schemas. Any call into Blood can grow memory.
export class Storage {
    readonly #wasm: Engine
    readonly #handle: bigint
    readonly #ids = new WeakMap<ComponentType, number>()
    #ptr = 0
    #capacity = 0

    constructor(module: WebAssembly.Module) {
        this.#wasm = new WebAssembly.Instance(module).exports as unknown as Engine
        this.#wasm.__wasm_call_ctors?.()
        this.#handle = this.#wasm.hb_new()
        if (!this.#handle) throw new Error("Could not create world")
    }

    close() {
        if (this.#ptr) this.#wasm.blood_free(this.#ptr, this.#capacity)
        this.#wasm.hb_close(this.#handle)
    }

    #id(type: ComponentType) {
        let id = this.#ids.get(type)
        if (id === undefined) {
            id = nativeId(type)
            if (id < 0) id = this.#wasm.hb_register(this.#handle, layout(type).words) >>> 0
            this.#ids.set(type, id)
        }
        return id
    }

    #reserve(words: number) {
        if (words > 0x3fffffff) throw new RangeError("Query exceeds WASM address space")
        const bytes = Math.max(words * 4, 64)
        if (bytes > this.#capacity) {
            const ptr = this.#wasm.blood_alloc(bytes, 16) >>> 0
            if (!ptr) throw new Error("WASM allocation failed")
            if (this.#ptr) this.#wasm.blood_free(this.#ptr, this.#capacity)
            this.#ptr = ptr
            this.#capacity = bytes
        }
        return this.#ptr
    }

    spawn() { return this.#wasm.hb_spawn(this.#handle) >>> 0 }
    despawn(slot: number) { return !!this.#wasm.hb_despawn(this.#handle, slot) }
    remove(slot: number, type: ComponentType) {
        return !!this.#wasm.hb_remove(this.#handle, slot, this.#id(type))
    }

    revision() { return this.#wasm.hb_revision(this.#handle) }

    select({ required, excluded, changes }: Query, capacity: number, since: bigint) {
        const ids = [...required, ...excluded].map(c => this.#id(c))
        const kinds = { added: 0, changed: 1, removed: 2 }
        const filters = changes.flatMap(({ type, kind }) => [this.#id(type), kinds[kind]])
        const ptr = this.#reserve(ids.length + filters.length + capacity)
        const words = new Uint32Array(this.#wasm.memory.buffer, ptr, ids.length + filters.length)
        words.set(ids)
        words.set(filters, ids.length)
        const out = ptr + words.byteLength
        const n = (filters.length
            ? this.#wasm.hb_query_since(this.#handle, ptr, ids.length, required.length,
                ptr + ids.length * 4, filters.length, since, out, capacity)
            : this.#wasm.hb_query(this.#handle, ptr, ids.length, required.length, out, capacity)) >>> 0
        if (n > capacity) throw new Error("Invalid query batch")
        return new Uint32Array(this.#wasm.memory.buffer, out, n).slice()
    }

    motion(seconds: number) {
        this.#wasm.hb_linear_motion(this.#handle, seconds)
    }

    native(type: ComponentType) {
        const ptr = this.#reserve(4)
        if (!this.#wasm.hb_native_view(this.#handle, this.#id(type), ptr, 4)) throw new Error("Missing native pool")
        return new NativeColumn(this.#wasm.memory, type, new Uint32Array(this.#wasm.memory.buffer, ptr, 4))
    }

    insert(type: ComponentType, slot: number, value: Uint32Array | Data) {
        if (value instanceof Uint32Array) return this.write(type, Uint32Array.of(slot), value)
        if (!this.#wasm.hb_native_insert(this.#handle, this.#id(type), slot)) throw new Error("Invalid native insert")
        this.native(type).write(slot, value)
    }

    publish(type: ComponentType, rows: Map<number, Data>) {
        const ptr = this.#reserve(rows.size)
        const column = this.native(type)
        const slots = new Uint32Array(this.#wasm.memory.buffer, ptr, rows.size)
        let i = 0
        for (const [slot, data] of rows) {
            column.write(slot, data)
            slots[i++] = slot
        }
        if (!this.#wasm.hb_native_changed(this.#handle, this.#id(type), ptr, rows.size)) {
            throw new Error("Invalid native edit")
        }
    }

    read(type: ComponentType, slots: Uint32Array, remote = false) {
        if (nativeId(type) >= 0) {
            const column = this.native(type)
            if (!remote) return column
            // Workers have a different memory. Send only selected rows, never the WASM buffer.
            return new DataView(encode(type, Array.from(slots, slot => column.read(slot)!), slots.length).buffer)
        }
        const id = this.#id(type)
        const words = slots.length * layout(type).words
        const ptr = this.#reserve(slots.length + words)
        new Uint32Array(this.#wasm.memory.buffer, ptr, slots.length).set(slots)
        const out = ptr + slots.byteLength
        if (!this.#wasm.hb_read(this.#handle, id, ptr, slots.length, out, words)) return undefined
        return new DataView(this.#wasm.memory.buffer.slice(out, out + words * 4))
    }

    write(type: ComponentType, slots: Uint32Array, values: Uint32Array) {
        const id = this.#id(type)
        const ptr = this.#reserve(slots.length + values.length)
        const buffer = new Uint32Array(this.#wasm.memory.buffer, ptr, slots.length + values.length)
        buffer.set(slots)
        buffer.set(values, slots.length)
        if (!this.#wasm.hb_write(this.#handle, id, ptr, slots.length, ptr + slots.byteLength, values.length)) {
            throw new Error("Invalid component batch")
        }
    }
}
