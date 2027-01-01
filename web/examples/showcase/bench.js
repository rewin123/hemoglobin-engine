import { simulation } from "./simulation.js"

export const flight = `@derive(System)
pub fn fly(
    birds: Query<(Mut<Transform>, LinearVelocity)>,
    dt: f32
) {
    birds.each { mut p, v =>
        p.translation.x += v.x * dt * 1.0
        p.translation.y += v.y * dt
        p.translation.z += v.z * dt
    }
}`

// Keep the comparison on the original system even when the live demo is accelerated.
export const fastFlight = flight.replace("dt * 1.0", "dt * 20.0")

export const simdFlight = `@derive(System)
pub fn fly(
    birds: Query<(Mut<Transform>, LinearVelocity)>,
    dt: f32
) {
    birds.each { mut p, v =>
        p.translation += v * dt
    }
}`

export const population = 100000
export function seed(n) {
    return () => ((n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296)
}

export async function flock() {
    const group = await simulation(population, flight)
    const p = group.data("Transform")
    const v = group.data("LinearVelocity")
    const rand = seed(39)
    for (let i = 0; i < group.count; i++) {
        const j = 10 * i, k = 3 * i
        p[j] = rand() * 1600
        p[j + 1] = (rand() + rand() + rand() - 1.5) * 0.85
        p[j + 2] = rand() * Math.PI * 2
        p[j + 6] = p[j + 7] = p[j + 8] = p[j + 9] = 1
        v[k] = 56 + 52 * rand()
        v[k + 1] = (rand() - 0.5) * 0.012
        v[k + 2] = 0.35 + rand() * 0.55
    }
    return group
}

// Both loops update three f32 coordinates with identical rounding and row strides.
export function jsStep(p, v, dt) {
    for (let j = 0, k = 0; j < p.length; j += 10, k += 3) {
        p[j] += Math.fround(v[k] * dt)
        p[j + 1] += Math.fround(v[k + 1] * dt)
        p[j + 2] += Math.fround(v[k + 2] * dt)
    }
}

async function bitWorld(positions, velocities) {
    const { createWorld, addEntity, addComponent, query } = await import("./vendor/bitecs.mjs")
    const world = createWorld()
    // Entity 0 is reserved. Use the same packed strides, indexed by entity ID.
    const p = new Float32Array((population+1)*10)
    const v = new Float32Array((population+1)*3)
    const Transform = { values: p }, LinearVelocity = { values: v }
    const components = [Transform, LinearVelocity]
    for (let i=0;i<population;i++) {
        const eid = addEntity(world)
        if (eid !== i+1) throw new Error("Unexpected bitECS ID")
        addComponent(world,eid,Transform)
        addComponent(world,eid,LinearVelocity)
    }
    p.set(positions,10)
    v.set(velocities,3)
    if (query(world, components).length !== population) throw new Error("Incomplete bitECS query")
    return {
        positions: () => p.subarray(10),
        step(dt) {
            const ids = query(world,components)
            for (let i=0;i<ids.length;i++) {
                const j = ids[i]*10, k = ids[i]*3
                p[j] += Math.fround(v[k]*dt)
                p[j+1] += Math.fround(v[k+1]*dt)
                p[j+2] += Math.fround(v[k+2]*dt)
            }
        },
    }
}

async function bevyWorld(positions, velocities) {
    const response = await fetch(new URL("./vendor/bevy.wasm", import.meta.url))
    if (!response.ok) throw new Error("Missing the optional Bevy benchmark module")
    const { instance } = await WebAssembly.instantiate(await response.arrayBuffer(),{})
    const bevy = instance.exports
    const ptr = bevy.init(population) >>> 0
    const data = new Float32Array(bevy.memory.buffer,ptr,population*13)
    data.set(positions)
    data.set(velocities,positions.length)
    bevy.setup()
    return {
        positions() {
            bevy.readback()
            return new Float32Array(bevy.memory.buffer,ptr,positions.length)
        },
        step: bevy.step,
    }
}

export async function benchmark() {
    const group = await flock()
    try {
        const wasm = group.data("Transform")
        const initial = wasm.slice()
        const p = initial.slice()
        const v = group.data("LinearVelocity")
        const bit = await bitWorld(p, v)
        const bevy = await bevyWorld(p, v)
        const dt = Math.fround(1 / 60)
        const step = {
            js: () => jsStep(p, v, dt),
            blood: () => group.step(dt),
            bitecs: () => bit.step(dt),
            bevy: () => bevy.step(dt),
        }
        const names = Object.keys(step)
        const samples = Object.fromEntries(names.map(key => [key,[]]))
        const batch = 64, warmup = 128
        for (const run of Object.values(step)) for (let i = 0; i < warmup; i++) run()
        function verify() {
            for (const [name,poses] of [["Blood",wasm],["bitECS",bit.positions()],["Bevy ECS",bevy.positions()]]) {
                const i = poses.findIndex((x, i) => i % 10 < 3 && x !== p[i])
                if (i !== -1) throw new Error(name + " mismatch at " + i + " (" + poses[i] + " vs " + p[i] + ")")
            }
        }
        verify()
        // Rotate which implementation runs first. Each gets every position five times.
        for (let trial = 0; trial < 20; trial++) {
            for (let i = 0; i < names.length; i++) {
                const name = names[(i + trial) % names.length]
                const run = step[name]
                const start = performance.now()
                for (let j = 0; j < batch; j++) run()
                samples[name].push((performance.now() - start) / batch)
            }
        }
        verify()
        const median = {}
        for (const name of names) {
            const times = samples[name].slice().sort((a,b) => a-b)
            median[name] = (times[9]+times[10])/2
        }
        const { compareFrames } = await import("./birds.js")
        const framePixels = compareFrames(initial, v, {
            js: p, blood: wasm, bitecs: bit.positions(), bevy: bevy.positions(),
        }, (warmup + batch * 20) * dt)
        return { ...median, samples, framePixels, count: group.count, batch, warmup, browser: navigator.userAgent }
    } finally {
        group.dispose()
    }
}
