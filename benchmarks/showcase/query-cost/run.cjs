// Compare query iteration strategies without changing the demo's Bevy binary.
const { chromium } = require("playwright")
const fs = require("node:fs")
const http = require("node:http")
const path = require("node:path")
const root = path.resolve(__dirname, "../../../web")
const variants = process.argv[2]
if (!variants || !fs.statSync(variants, { throwIfNoEntry: false })?.isFile()) {
    throw new Error("Pass the path to the patched bevy_flight.wasm as the first argument")
}

const server = http.createServer((req, res) => {
    if (req.url === "/") {
        res.setHeader("Content-Type", "text/html")
        return res.end('<script type="importmap">{"imports":{"hemoglobin-engine":"/dist/index.js"}}</script>')
    }
    const probe = req.url === "/variants.wasm"
    const file = probe ? variants : path.resolve(root, "." + req.url)
    if (!probe && (!file.startsWith(root + path.sep) || !/\.(wasm|m?js)$/.test(file) || !fs.existsSync(file))) {
        return res.writeHead(404).end()
    }
    res.setHeader("Content-Type", probe || file.endsWith(".wasm") ? "application/wasm" : "text/javascript")
    fs.createReadStream(file).pipe(res)
})

// This function runs entirely in Chromium. Each method has a separate world.
async function test() {
    const { flock } = await import("/examples/showcase/bench.js")
    const hb = await flock()
    const n = hb.count
    const positions = hb.data("Transform")
    const velocities = hb.data("LinearVelocity")
    const dt = Math.fround(1 / 60)
    const steps = { blood: dt => hb.step(dt) }
    const checks = {}
    const modules = [
        ["/examples/showcase/vendor/bevy.wasm", ["original"]],
        ["/variants.wasm", ["step", "cached", "untracked", "dense", "dense_untracked", "each"]]
    ]
    for (const [file, methods] of modules) {
        const mod = await WebAssembly.compileStreaming(fetch(file))
        for (const name of methods) {
            const api = new WebAssembly.Instance(mod, {}).exports
            const ptr = api.init(n) >>> 0
            const data = new Float32Array(api.memory.buffer, ptr, n * 13)
            data.set(positions)
            data.set(velocities, n * 10)
            api.setup()
            const fn = api[name === "original" ? "step" : name]
            steps[name] = () => fn(dt)
            checks[name] = () => {
                api.readback()
                const rows = new Float32Array(api.memory.buffer, ptr, n * 10)
                const mismatch = positions.findIndex((v, i) => i % 10 < 3 && v !== rows[i])
                if (mismatch !== -1) throw new Error(name + " mismatch at " + mismatch)
            }
        }
    }
    for (const fn of Object.values(steps)) {
        for (let j = 0; j < 128; j++) fn(dt)
    }
    Object.values(checks).forEach(fn => fn())
    const ids = Object.keys(steps)
    const times = Object.fromEntries(ids.map(id => [id, []]))
    for (let trial = 0; trial < 24; trial++) {
        for (let k = 0; k < ids.length; k++) {
            const id = ids[(trial + k) % ids.length]
            const fn = steps[id]
            const start = performance.now()
            for (let j = 0; j < 64; j++) fn(dt)
            times[id].push((performance.now() - start) / 64)
        }
    }
    Object.values(checks).forEach(fn => fn())
    hb.dispose()
    return { times, browser: navigator.userAgent }
}

function median(xs) {
    const sorted = xs.slice().sort((a, b) => a - b)
    return (sorted[Math.floor((xs.length - 1) / 2)] + sorted[Math.floor(xs.length / 2)]) / 2
}

server.listen(0, "127.0.0.1", async () => {
    try {
        const runs = []
        for (let n = 0; n < 5; n++) {
            const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined })
            try {
                const page = await browser.newPage()
                await page.goto("http://127.0.0.1:" + server.address().port)
                const result = await page.evaluate(test)
                result.medians = Object.fromEntries(Object.entries(result.times).map(([k, xs]) => [k, median(xs)]))
                runs.push(result)
            } finally {
                await browser.close()
            }
        }
        const keys = Object.keys(runs[0].medians)
        const summary = Object.fromEntries(keys.map(k => [k, median(runs.map(r => r.medians[k]))]))
        console.log(JSON.stringify({ summary, runs }, null, 2))
    } catch (error) {
        console.error(error)
        process.exitCode = 1
    } finally {
        server.close()
    }
})
