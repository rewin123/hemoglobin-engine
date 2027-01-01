// One compiler instance can compile many systems. It never receives a game
// memory or an entity handle. Generated modules import only env.memory.
const utf8 = new TextEncoder()
const text = new TextDecoder("utf-8", { fatal: true })
const MAX_SOURCE = 16 * 1024
const MAX_SCHEMAS = 64 * 1024
const MAX_OUTPUT = 512 * 1024
const identifier = /^[A-Za-z_][A-Za-z0-9_]*$/
const xy = ["x", "y"]
const xyz = [...xy, "z"]
const xyzw = [...xyz, "w"]
const defaults = {
    Vec2: xy, Vec3: xyz, Vec4: xyzw,
    Vec2i: { fields: xy, kind: "i32" },
    Vec3i: { fields: xyz, kind: "i32" },
    Vec4i: { fields: xyzw, kind: "i32" },
    Transform: [...xyz, "qx", "qy", "qz", "qw", "sx", "sy", "sz"],
    LinearVelocity: xyz,
    LinearRotation: xyz,
    Position: xyz,
    Velocity: xyz,
}

export class CompileError extends SyntaxError {
    constructor(message, source, byteOffset) {
        const prefix = text.decode(source.subarray(0, byteOffset))
        const lines = prefix.split("\n")
        const line = lines.length, column = lines.at(-1).length + 1
        super(`${line}:${column} ${message}`)
        this.name = "CompileError"
        this.line = line
        this.column = column
        this.offset = prefix.length
        this.byteOffset = byteOffset
    }
}

function schemas(components) {
    const rows = []
    for (const [name, schema] of Object.entries({ ...defaults, ...components })) {
        const fields = Array.isArray(schema) ? schema : schema?.fields
        const kind = schema?.kind ?? "f32"
        if (!identifier.test(name) || !Array.isArray(fields) || !fields.length || !["f32", "i32"].includes(kind) ||
            !Array.from(fields).every(field => typeof field === "string" && identifier.test(field)) ||
            new Set(fields).size !== fields.length) {
            throw new TypeError("Invalid component schema for " + name)
        }
        if (name === "Transform" || /^Vec[234]i?$/.test(name)) {
            const preset = defaults[name]
            const expected = Array.isArray(preset) ? preset : preset.fields
            if (kind !== (preset.kind ?? "f32") || fields.join(" ") !== expected.join(" "))
                throw new TypeError("Cannot override built-in layout for " + name)
        }
        rows.push((kind === "i32" ? "!" : "") + [name, ...fields].join(" "))
    }
    const data = utf8.encode(rows.join("\n"))
    if (data.length > MAX_SCHEMAS) throw new RangeError("Component schemas exceed 64 KiB")
    return data
}

// Decode only compiler-generated metadata. Keep the checked module captured by
// the closure, so editing program.bytes cannot swap the executable underneath us.
function program(bytes) {
    const module = new WebAssembly.Module(bytes)
    const [section] = WebAssembly.Module.customSections(module, "hb.system")
    const [name, paramsLine, ...terms] = text.decode(section).split("\n")
    const params = Object.freeze(paramsLine.trim().split(" ").filter(Boolean))
    const columns = Object.freeze(terms.map(term => {
        const integer = term[1] === "!"
        const [type, ...fields] = term.slice(integer ? 2 : 1).split(" ")
        return Object.freeze({
            type, ...(integer && { kind: "i32" }), write: term[0] === "+", fields: Object.freeze(fields), stride: fields.length * 4,
        })
    }))

    function instantiate(memory) {
        const instance = new WebAssembly.Instance(module, { env: { memory } })
        const length = columns.length + params.length
        return function step(count, ...args) {
            if (args.length !== length) throw new TypeError(`Expected ${columns.length} pointers and ${params.length} scalars`)
            if (!Number.isInteger(count) || count < 0 || count > 0xffffffff) throw new RangeError("Invalid row count")
            const size = memory.buffer.byteLength
            for (let i = 0; i < columns.length; i++) {
                const start = args[i], end = start + count * columns[i].stride
                if (!Number.isInteger(start) || start < 0 || start % 4 || end > size)
                    throw new RangeError("Invalid column range for " + columns[i].type)
                for (let j = 0; j < i; j++) {
                    if (!columns[i].write && !columns[j].write) continue
                    if (start < args[j] + count * columns[j].stride && args[j] < end)
                        throw new RangeError("Overlapping mutable column " + columns[i].type)
                }
            }
            for (let i = 0; i < params.length; i++) {
                const v = args[columns.length + i]
                if (!Number.isFinite(v) || !Number.isFinite(Math.fround(v)))
                    throw new TypeError("Expected a finite f32 for " + params[i])
            }
            instance.exports.run(count, ...args)
        }
    }

    return Object.freeze({ name, params, columns, bytes, module, instantiate })
}

export function createCompiler(input) {
    const module = input instanceof WebAssembly.Module ? input : new WebAssembly.Module(input)
    function fresh() {
        const e = new WebAssembly.Instance(module).exports
        e.__wasm_call_ctors?.()
        if (typeof e.hb_compile !== "function") throw new TypeError("Expected the Blood ECS compiler")
        return e
    }
    let e = fresh()
    function emit(source, { components } = {}) {
        if (typeof source !== "string") throw new TypeError("Expected Blood source")
        const raw = utf8.encode(source)
        if (!raw.length || raw.length > MAX_SOURCE) throw new RangeError("Expected 1 to 16384 source bytes")
        const schema = schemas(components)
        let bytes
        try {
            const size = raw.length + schema.length + MAX_OUTPUT
            const begin = e.blood_alloc(size, 16) >>> 0
            if (!begin) throw new Error("Cannot allocate compiler memory")
            const layout = begin + raw.length
            const output = layout + schema.length
            new Uint8Array(e.memory.buffer, begin, raw.length).set(raw)
            new Uint8Array(e.memory.buffer, layout, schema.length).set(schema)
            const n = e.hb_compile(begin, raw.length, layout, schema.length, output, MAX_OUTPUT) >>> 0
            bytes = new Uint8Array(e.memory.buffer, output, n).slice()
            e.blood_free(begin, size)
        } catch (error) {
            // A Blood runtime trap invalidates this instance. Old game modules
            // and their separate memory are unaffected.
            e = fresh()
            throw error
        }
        if (!bytes.length) throw new RangeError("System exceeds the compiler output budget")
        if (bytes[0] === 255) {
            const offset = new DataView(bytes.buffer).getUint32(1, true)
            throw new CompileError(text.decode(bytes.subarray(5)), raw, offset)
        }
        return bytes
    }

    function compile(source, options) {
        const bytes = emit(source, options)
        if (bytes[0] === 254)
            throw new CompileError("Use compileQueries for multiple Query parameters", utf8.encode(source), 0)
        return program(bytes)
    }

    function compileQueries(source, options) {
        const bytes = emit(source, options)
        if (bytes[0] !== 254) return Object.freeze([program(bytes)])
        const view = new DataView(bytes.buffer)
        const programs = []
        let at = 1
        while (at < bytes.length) {
            const length = view.getUint32(at, true)
            at += 4
            programs.push(program(bytes.slice(at, at + length)))
            at += length
        }
        return Object.freeze(programs)
    }

    return Object.freeze({ compile, compileQueries })
}

export async function loadCompiler(input = new URL("./compiler.wasm", import.meta.url)) {
    if (typeof input === "string") input = new URL(input, import.meta.url)
    if (input instanceof URL) {
        if (input.protocol === "file:") {
            const { readFile } = await import("node:fs/promises")
            input = await readFile(input)
        } else {
            const response = await fetch(input)
            if (!response.ok) throw new Error("Cannot load ECS compiler (HTTP " + response.status + ")")
            input = await response.arrayBuffer()
        }
    }
    return createCompiler(input instanceof WebAssembly.Module ? input : await WebAssembly.compile(input))
}
