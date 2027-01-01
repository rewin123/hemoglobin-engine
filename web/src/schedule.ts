import { Commands, definition, entity, type System } from "./system.js"
import type { ResourceType } from "./resource.js"
import type { ComponentType } from "./component.js"
import type { World } from "./index.js"

export const runSchedule = Symbol("runSchedule")
export const prepareSchedule = Symbol("prepareSchedule")
type Start = (job: System) => Promise<void>
type Access = Map<ComponentType | ResourceType, boolean>

function accesses(job: System): Access | null {
    const result: Access = new Map()
    for (const q of job[definition].params) {
        // Structural writes can invalidate membership for any query.
        if (q === Commands) return null
        if ("resource" in q) {
            result.set(q.resource, q.write)
            continue
        }
        // Changed reads revision metadata, which writers update on completion.
        for (const { kind, type } of q.changes) {
            if (kind === "changed" && !result.has(type)) result.set(type, false)
        }
        for (const term of q.terms) {
            if (term === entity) continue
            const write = "write" in term
            const type = write ? term.write : term
            result.set(type, write || !!result.get(type))
        }
    }
    return result
}

function conflict(a: Access | null, b: Access | null) {
    if (!a || !b) return true
    for (const [type, write] of a) if (b.has(type) && (write || b.get(type))) return true
    return false
}

function compile(systems: readonly System[]) {
    const ids = new Map<object, number>()
    const nodes = systems.map((job, i) => {
        const { id } = job[definition]
        if (ids.has(id)) throw new Error("Duplicate system in schedule")
        ids.set(id, i)
        return { job, waiting: 0, next: new Set<number>(), conflicts: new Set<number>(), access: accesses(job) }
    })
    function connect(a?: number, b?: number) {
        if (a === undefined || b === undefined) throw new Error("Missing system in schedule")
        if (!nodes[a].next.has(b)) {
            nodes[a].next.add(b)
            nodes[b].waiting++
        }
    }
    nodes.forEach(({ job, access, conflicts }, i) => {
        for (const id of job[definition].predecessors) connect(ids.get(id), i)
        for (const id of job[definition].successors) connect(i, ids.get(id))
        for (let j = 0; j < i; j++) {
            if (conflict(access, nodes[j].access)) {
                conflicts.add(j)
                nodes[j].conflicts.add(i)
            }
        }
    })
    const waiting = nodes.map(n => n.waiting)
    const order = waiting.flatMap((n, i) => n === 0 ? [i] : [])
    for (const i of order) for (const j of nodes[i].next) if (--waiting[j] === 0) order.push(j)
    if (order.length !== nodes.length) throw new Error("Cycle in schedule")
    return nodes
}

type Plan = ReturnType<typeof compile>

function pick(nodes: Plan, ready: Set<number>, running: Set<number>) {
    let best: number | undefined, cost = Infinity
    candidate: for (const i of ready) {
        let blocked = 0
        for (const j of nodes[i].conflicts) {
            if (running.has(j)) continue candidate
            if (ready.has(j)) blocked++
        }
        if (!blocked) return i
        if (blocked < cost) { best = i; cost = blocked }
    }
    return best
}

// Refill free slots on *each* completion. On failure drain all already started
// jobs before releasing the world, without starting dependent systems.
async function dispatch(nodes: Plan, width: number, start: Start) {
    const waiting = nodes.map(n => n.waiting)
    const ready = new Set(waiting.flatMap((n, i) => n === 0 ? [i] : []))
    const running = new Set<number>()
    if (!nodes.length) return
    await new Promise<void>((resolve, reject) => {
        let failed = false, error: unknown
        function finish(i: number) {
            running.delete(i)
            for (const j of nodes[i].next) if (--waiting[j] === 0) ready.add(j)
            pump()
        }
        function pump() {
            while (!failed && running.size < width) {
                const i = pick(nodes, ready, running)
                if (i === undefined) break
                ready.delete(i)
                running.add(i)
                start(nodes[i].job).then(() => finish(i), reason => {
                    if (!failed) { failed = true; error = reason }
                    finish(i)
                })
            }
            if (!running.size) {
                if (failed) reject(error)
                else resolve()
            }
        }
        pump()
    })
}

export class Schedule {
    readonly #systems: System[] = []
    readonly #width: number
    #plan?: Plan

    constructor(concurrency = Math.max(2, globalThis.navigator?.hardwareConcurrency ?? 2)) {
        if (!Number.isSafeInteger(concurrency) || concurrency < 1) throw new RangeError("Invalid concurrency")
        this.#width = concurrency
    }

    add(job: System): this {
        this.#systems.push(job)
        this.#plan = undefined
        return this
    }

    // App prepares all stages before the first write and holds one world
    // reservation across the entire frame.
    [prepareSchedule]() {
        const plan = this.#plan ??= compile(this.#systems)
        return (start: Start) => dispatch(plan, this.#width, start)
    }

    async run(world: World): Promise<void> {
        await world[runSchedule](this[prepareSchedule]())
    }
}
