import { nativeTypes, nativeId } from "./native.js"
import { component } from "./component.js"
import { Commands, definition, entity, Frame, type System } from "./system.js"
import type { Request, Response } from "./pool.js"

async function run({ remote, schemas, batches, names, nativeIds }: Request): Promise<Response> {
    try {
        const job: System = (await import(remote.url))[remote.name]
        const spec = job?.[definition]
        if (!spec) throw new TypeError("Expected exported system " + remote.name)
        // Reject accidental selection of an export with a different signature.
        if (JSON.stringify(spec.names) !== JSON.stringify(names)) {
            throw new TypeError("Mismatched worker query names for " + remote.name)
        }
        if (spec.params.length !== batches.length || spec.params.some((q, i) => {
            const batch = batches[i]
            if (!batch || q === Commands) return true
            if ("resource" in q) {
                return !("fields" in batch) || batch.write !== q.write ||
                    JSON.stringify(q.resource.schema) !== JSON.stringify(batch.schema)
            }
            if (!("columns" in batch)) return true
            const { columns } = batch
            return columns.length !== q.terms.length || q.terms.some((term, j) => {
                const c = columns[j]
                if (term === entity) return c !== null
                if (!c || c.write !== ("write" in term)) return true
                const type = "write" in term ? term.write : term
                return nativeId(type) !== nativeIds[c.type] || JSON.stringify(type.schema) !== JSON.stringify(schemas[c.type])
            })
        })) throw new TypeError("Mismatched worker queries for " + remote.name)
        const frame = new Frame(schemas.map((schema, i) => nativeTypes[nativeIds[i]] ?? component(schema)), [])
        try {
            await spec.run(...batches.map(batch => frame.bind(batch)))
            return {
                changes: Array.from(frame.changes, ([type, rows]) => [frame.types.indexOf(type), rows]),
                resources: batches.flatMap((b, i) => b && "fields" in b && b.write ? [[i, b.fields]] : []),
            }
        } finally {
            frame.end()
        }
    } catch (error) {
        return { error: error instanceof Error ? error.message : String(error) }
    }
}

if (typeof self !== "undefined") {
    self.onmessage = async event => self.postMessage(await run(event.data))
} else {
    const { parentPort } = await import("node:worker_threads")
    parentPort!.on("message", async data => parentPort!.postMessage(await run(data)))
}
