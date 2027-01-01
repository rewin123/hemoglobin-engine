import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const path = process.argv[2] ?? "target/wasm32-unknown-unknown/release/bevy_flight.wasm"
const module = new WebAssembly.Module(readFileSync(path))
assert.deepEqual(WebAssembly.Module.imports(module), [])
const { memory, init, setup, step, readback } = new WebAssembly.Instance(module, {}).exports

// Keep the check independent of the web package and any browser runtime.
for (const count of [0, 1, 100_000, 3]) {
    const address = init(count) >>> 0
    assert.equal(address % 4, 0)
    const view = () => new Float32Array(memory.buffer, address, 13 * count)
    const expected = new Float32Array(13 * count)
    for (let i = 0; i < expected.length; i++) expected[i] = ((i * 47) % 199 - 100) / 17
    view().set(expected)
    setup()
    for (const dt of [1 / 60, 0, 0.25, -0.5, 1 / 30].map(Math.fround)) {
        step(dt)
        for (let i = 0; i < count; i++) {
            const p = i * 10
            const v = 10 * count + i * 3
            for (let axis = 0; axis < 3; axis++)
                expected[p + axis] += Math.fround(expected[v + axis] * dt)
        }
    }
    readback()
    assert.deepEqual(view(), expected)
    console.log(`Verified all 13 fields across ${count} rows`)
}
