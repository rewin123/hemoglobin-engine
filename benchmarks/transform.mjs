// Run after "npm run build" in web/. Measure translation, no rendering or spawning.
import assert from "node:assert/strict"
import { performance } from "node:perf_hooks"
import {
    DeltaTime,
    LinearVelocity,
    Mut,
    Query,
    Res,
    Transform,
    component,
    createWorld,
    linearMotion,
    system,
} from "../web/dist/index.js"

const count = Number(process.argv[2] ?? 1000)
if (!Number.isSafeInteger(count) || count < 1) throw new Error("Expected a positive entity count")
const warmup = 30,
    steps = 150
const dynamicPose = component(Transform.schema)
const dynamicSpeed = component(LinearVelocity.schema)
function jsMove(pose, speed) {
    return system(Res(DeltaTime), Query(Mut(pose), speed), (time, rows) => {
        for (const [t, v] of rows) {
            t.x += v.x * time.seconds
            t.y += v.y * time.seconds
            t.z += v.z * time.seconds
        }
    })
}

async function scene(pose, speed, step) {
    const world = await createWorld()
    world.insertResource(DeltaTime({ seconds: 0.25 }))
    let last
    for (let i = 0; i < count; i++) {
        last = world.spawn(pose(Transform({ x: i }).fields), speed({ x: 1, y: -2, z: 3 }))
    }
    return {
        times: [],
        run() {
            world.runSystem(step)
        },
        check() {
            const result = world.get(last, pose)
            const ticks = warmup + steps
            assert.equal(result.x, count - 1 + ticks / 4)
            assert.equal(result.y, -ticks / 2)
            assert.equal(result.z, ticks * 0.75)
            world.close()
        },
    }
}
const jobs = {
    dynamicJS: await scene(dynamicPose, dynamicSpeed, jsMove(dynamicPose, dynamicSpeed)),
    nativeJS: await scene(Transform, LinearVelocity, jsMove(Transform, LinearVelocity)),
    bloodWasm: await scene(Transform, LinearVelocity, linearMotion),
}
const order = Object.values(jobs)
for (let i = 0; i < warmup + steps; i++) {
    order.push(order.shift())
    for (const job of order) {
        const start = performance.now()
        job.run()
        const dt = performance.now() - start
        if (i >= warmup) job.times.push(dt)
    }
}
console.log({ count, steps, node: process.version })
for (const [name, job] of Object.entries(jobs)) {
    job.check()
    const sorted = job.times.sort((a, b) => a - b)
    console.log(name, { p50ms: sorted[Math.floor(steps / 2)], p95ms: sorted[Math.ceil(steps * 0.95) - 1] })
}
