import type { ComponentType, Data } from "./component.js"
import type { Input, Remote } from "./system.js"

export type Request = {
    remote: Remote
    schemas: ComponentType["schema"][]
    nativeIds: number[]
    batches: Input[]
    names?: readonly string[]
}
export type Response = { changes: [number, Map<number, Data>][]; resources: [number, Data][] } | { error: string }
type Thread = Worker | import("node:worker_threads").Worker
type Slot = { thread: Thread; pending?: { resolve(value: Response): void; reject(reason: unknown): void } }

// One owner per world. Node threads are unreferenced while idle, and World.close
// terminates both browser and Node workers.
export class WorkerPool {
    readonly #slots = new Set<Slot>()

    async #create() {
        let slot: Slot
        const complete = (result: Response) => {
            slot.pending?.resolve(result)
            slot.pending = undefined
            if ("unref" in slot.thread) slot.thread.unref()
        }
        const fail = (error: unknown) => {
            this.#slots.delete(slot)
            slot.pending?.reject(error)
            slot.pending = undefined
            void slot.thread.terminate()
        }
        if (typeof Worker === "function") {
            const thread = new Worker(new URL("./worker.js", import.meta.url), { type: "module" })
            slot = { thread }
            thread.onmessage = event => complete(event.data)
            thread.onerror = event => fail(new Error(event.message || "System worker failed"))
            thread.onmessageerror = fail
        } else {
            const { Worker: NodeWorker } = await import("node:worker_threads")
            const thread = new NodeWorker(new URL("./worker.js", import.meta.url))
            slot = { thread }
            thread.on("message", complete)
            thread.on("error", fail)
            thread.on("messageerror", fail)
            thread.on("exit", code => {
                if (this.#slots.delete(slot)) slot.pending?.reject(new Error("System worker exited with code " + code))
            })
        }
        return slot
    }

    async run(request: Request) {
        const slot = [...this.#slots].find(s => !s.pending) ?? await this.#create()
        this.#slots.add(slot)
        const buffers = request.batches.flatMap(b => b && "columns" in b ? [
            b.slots.buffer as ArrayBuffer,
            ...b.columns.flatMap(c => c?.data instanceof DataView ? [c.data.buffer as ArrayBuffer] : []),
        ] : [])
        return new Promise<Response>((resolve, reject) => {
            slot.pending = { resolve, reject }
            try {
                if ("ref" in slot.thread) slot.thread.ref()
                slot.thread.postMessage(request, buffers)
            } catch (error) {
                slot.pending = undefined
                if ("unref" in slot.thread) slot.thread.unref()
                reject(error)
            }
        })
    }

    close() {
        for (const { thread } of this.#slots) void thread.terminate()
        this.#slots.clear()
    }
}
