import { layout, type ComponentType, type Data } from "./component.js"
import { Mut, Query, system, type System, type Rows } from "./system.js"

export interface BloodProgram {
    readonly params: readonly string[]
    readonly columns: readonly {
        type: string
        fields: readonly string[]
        stride: number
        write: boolean
        kind?: "f32" | "i32"
    }[]
    instantiate(memory: WebAssembly.Memory): (...args: number[]) => void
}

function signature(program: BloodProgram) {
    return JSON.stringify([program.params, program.columns.map(c => [c.type, c.fields, c.stride, c.write, c.kind ?? "f32"])])
}

/** Fixed membership and one shared row order. Each column stays in WASM across steps and edits. */
export class BloodGroup {
    readonly #count: number
    #memory?: WebAssembly.Memory
    readonly #signature: string
    readonly #arity: number
    readonly #views = new Map<string, Float32Array | Int32Array>()
    readonly #offsets: number[] = []
    #run?: (...args: number[]) => void

    constructor(count: number, program: BloodProgram) {
        if (!Number.isSafeInteger(count) || count < 0 || count > 0xffffffff) throw new RangeError("Invalid group size")
        this.#count = count
        this.#signature = signature(program)
        this.#arity = program.params.length
        let end = 0
        for (const { stride, fields, kind = "f32" } of program.columns) {
            if (!fields.length || stride !== fields.length * 4 || (kind !== "f32" && kind !== "i32")) {
                throw new TypeError("Expected packed f32 or i32 components")
            }
            this.#offsets.push(end)
            end += count * stride
        }
        if (!program.columns.length || end > 0xffffffff) throw new RangeError("Invalid group layout")
        const pages = Math.max(1, Math.ceil(end / 65536))
        this.#memory = new WebAssembly.Memory({ initial: pages, maximum: pages })
        program.columns.forEach(({ type, fields, kind }, i) => {
            if (this.#views.has(type)) throw new TypeError("Duplicate column " + type)
            const ArrayType = kind === "i32" ? Int32Array : Float32Array
            this.#views.set(type, new ArrayType(this.#memory!.buffer, this.#offsets[i], count * fields.length))
        })
        this.replace(program)
    }

    get count() { return this.#count }

    /** Mutable, row-major f32 or i32 values. Rows start zeroed. */
    data(name: string): Float32Array | Int32Array {
        const view = this.#views.get(name)
        if (!view) throw new Error("Unknown column " + name)
        return view
    }

    replace(program: BloodProgram) {
        if (!this.#memory) throw new Error("Group closed")
        if (signature(program) !== this.#signature) throw new TypeError("Incompatible system signature")
        this.#run = program.instantiate(this.#memory)
    }

    step(...args: number[]) {
        if (!this.#run) throw new Error("Group closed")
        if (args.length !== this.#arity || !args.every(v => Number.isFinite(v) && Number.isFinite(Math.fround(v)))) {
            throw new TypeError("Expected " + this.#arity + " finite f32 parameters")
        }
        this.#run(this.#count, ...this.#offsets, ...args)
    }

    close() {
        this.#run = undefined
        this.#views.clear()
        this.#memory = undefined
    }
}

function bindQuery(program: BloodProgram, bindings: Record<string, ComponentType>) {
    const terms = program.columns.map(({ type, fields, write, kind = "f32" }) => {
        const component = bindings[type]
        if (!component) throw new TypeError("Missing component " + type)
        const schema = layout(component).fields
        if (schema.length !== fields.length || schema.some((f, i) => f.kind !== kind || f.key !== fields[i])) {
            throw new TypeError("Incompatible component " + type)
        }
        return write ? Mut(component) : component
    })
    let group: BloodGroup | undefined
    const query = Query(...terms)
    function run(matches: Rows<Query>, args: number[]) {
        const rows = Array.from(matches) as Data[][]
        if (!rows.length) return
        if (group?.count !== rows.length) group = new BloodGroup(rows.length, program)
        const views = program.columns.map(c => group!.data(c.type))
        for (const [i, { fields }] of program.columns.entries()) {
            let at = 0
            for (const row of rows) for (const key of fields) views[i][at++] = row[i][key] as number
        }
        group.step(...args)
        for (const [i, { fields, write }] of program.columns.entries()) {
            if (!write) continue
            let at = 0
            for (const row of rows) for (const key of fields) row[i][key] = views[i][at++]
        }
    }
    return { query, run }
}

/** Stage each query in isolated memory, executing the loops in source order.
 * The normal World commit and scheduler see only the declared mutable columns. */
export function bloodSystem(
    compiled: BloodProgram | readonly BloodProgram[],
    bindings: Record<string, ComponentType>,
    parameters: () => number[] = () => [],
): System<void> {
    const programs = "columns" in compiled ? [compiled] : compiled
    if (!programs.length) throw new TypeError("Expected a compiled query")
    if (programs.some(p => JSON.stringify(p.params) !== JSON.stringify(programs[0].params))) {
        throw new TypeError("Incompatible scalar parameters")
    }
    const loops = programs.map(p => bindQuery(p, bindings))
    return system(...loops.map(loop => loop.query), (...matches) => {
        const args = parameters()
        loops.forEach((loop, i) => loop.run(matches[i], args))
    })
}
