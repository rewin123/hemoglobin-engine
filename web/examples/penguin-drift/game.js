import {
    Commands,
    Entity,
    Mut,
    Query,
    Res,
    ResMut,
    Startup,
    Update,
    bool,
    component,
    f32,
    plugin,
    resource,
    system,
    u32,
} from "../../dist/index.js"

// Coordinates are in metres along the piste. A follower's position is (x, distance - lag).
export const FINISH = 1080
export const LIMIT = 7.5
export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
export const bend = (s) => 4 * Math.sin(s / 38) + 2.4 * Math.sin(s / 22)
export const Input = resource({
    dt: f32(0),
    axis: f32(0),
    target: f32(0),
    drag: bool(false),
    jump: bool(false),
    reset: bool(false),
})
export const Run = resource({
    x: f32(0),
    vx: f32(0),
    distance: f32(0),
    speed: f32(18),
    height: f32(0),
    vy: f32(0),
    cooldown: f32(0),
    stun: f32(0),
    flock: u32(1),
    recruited: u32(1),
    jumps: u32(0),
    broken: u32(0),
    time: f32(0),
})
export const Friend = component({ id: u32, x: f32, lag: f32, vx: f32(0), vz: f32(0), hop: f32(0) })
export const Gate = component({ index: u32, passed: bool(false), hit: bool(false), at: f32(0) })

// Each row places a flock and optionally a hazard, jump or ice fort. The opening
// stretch teaches steering before the first barrier. The last fort is a free smash.
const rows = [
    [16, 0, 5],
    [44, -4, 8],
    [71, 3, 10],
    [97, 3, 0, "ramp", 3],
    [118, 0, 12, "barrier", 0],
    [149, -4, 12, "barrier", 4],
    [177, -3, 0, "fort", 0],
    [206, 3, 15],
    [232, 5, 14, "barrier", -2],
    [257, 0, 0, "ramp", 0],
    [277, -3, 18, "barrier", 2],
    [303, 4, 16],
    [333, -2, 20, "barrier", 5],
    [360, 0, 0, "fort", 0],
    [388, -5, 18],
    [415, 0, 18, "barrier", -5],
    [441, 4, 0, "ramp", 4],
    [463, 4, 20, "barrier", 4],
    [490, -3, 22],
    [521, -5, 22, "barrier", 1],
    [550, 0, 0, "fort", 0],
    [576, 4, 22],
    [604, -2, 24, "barrier", 4],
    [628, -4, 0, "ramp", -4],
    [650, -4, 22, "barrier", -4],
    [681, 3, 24],
    [709, 4, 24, "barrier", -2],
    [735, -4, 24, "barrier", 3],
    [765, 0, 0, "fort", 0],
    [796, 1, 25],
    [827, 5, 25, "barrier", -1],
    [852, -3, 0, "ramp", -3],
    [875, -3, 25, "barrier", -3],
    [908, 3, 25],
    [935, -4, 25, "barrier", 3],
    [967, 0, 25],
    [993, 4, 25, "barrier", -3],
    [1023, 0, 30],
    [1050, 0, 0, "fort", 0],
]
export const course = rows.flatMap(([s, x, count, obstacle, ox]) => [
    ...(obstacle ? [{ kind: obstacle, s, x: ox }] : []),
    ...(count ? [{ kind: "group", s: s + (obstacle === "barrier" && ox === x ? 6 : 0), x, count }] : []),
])
export const capacity = 1 + rows.reduce((total, row) => total + row[2], 0)

const setup = system(Commands, (commands) => {
    course.forEach((_, index) => commands.spawn(Gate({ index })))
})

function leap(run, strength) {
    run.vy = strength
    run.height = 0.02
    run.cooldown = 1.65
    run.jumps++
}

const steer = system({ input: Res(Input), run: ResMut(Run) }, ({ input, run }) => {
    if (input.reset) Object.assign(run, Run().fields)
    if (!input.dt) return
    if (input.jump && run.cooldown <= 0 && run.stun <= 0 && run.distance < FINISH) leap(run, 10)
    const n = Math.ceil(input.dt * 60),
        dt = input.dt / n
    for (let i = 0; i < n; i++) {
        run.time += dt
        run.cooldown = Math.max(0, run.cooldown - dt)
        run.stun = Math.max(0, run.stun - dt)
        const goal = input.drag ? clamp((input.target - run.x) * 11, -18, 18) : input.axis * 16
        const steering = run.distance < FINISH && run.stun <= 0 ? goal : 0
        run.vx += (steering - run.vx) * (1 - Math.exp(-dt * (input.drag ? 11 : 8)))
        run.x += run.vx * dt
        if (Math.abs(run.x) > LIMIT) {
            run.x = Math.sign(run.x) * LIMIT
            run.vx *= -0.22
        }
        run.vy -= 21 * dt
        run.height = Math.max(0, run.height + run.vy * dt)
        if (run.height === 0) run.vy = 0
        run.speed = (18 + Math.min(run.distance / 110, 9)) * (1 - run.stun * 0.95)
        run.distance += run.speed * dt
    }
})

// Up to 30 birds abreast at full size. Keep fronts tight and let the tail fan out.
function formation(i) {
    const row = Math.min(13, Math.floor((Math.sqrt(4 * i + 9) - 3) / 2))
    const size = 2 * row + 4
    const col = i - row * (row + 3)
    const depth = row + Math.floor(col / size)
    return [((col % size) - (size - 1) / 2 + (depth % 2) * 0.35) * 0.62, 1.84 + depth * 0.73]
}

const gates = system(
    {
        commands: Commands,
        input: Res(Input),
        run: ResMut(Run),
        gates: Query(Mut(Gate)),
        birds: Query(Entity, Friend),
    },
    ({ commands, input, run, gates, birds }) => {
        if (input.reset) {
            for (const [e] of birds) commands.despawn(e)
            for (const [g] of gates) Object.assign(g, Gate({ index: g.index }).fields)
            return
        }
        if (!input.dt) return
        for (const [g] of gates) {
            const { s, x, kind, count } = course[g.index]
            if (g.passed || run.distance < s) continue
            g.passed = true
            const dx = Math.abs(run.x - (run.vx * (run.distance - s)) / run.speed - x)
            if (kind === "group") {
                if (dx > 2.8) continue
                for (let i = 0; i < count; i++) {
                    const id = run.flock - 1 + i
                    commands.spawn(
                        Friend({
                            id,
                            x: x + ((i % 5) - 2) * 0.56,
                            lag: Math.floor(i / 5) * 0.56,
                            hop: 0.38 + 0.09 * (i % 4),
                        }),
                    )
                }
                run.flock += count
                run.recruited += count
            } else if (kind === "barrier") {
                if (dx > 2.5 || run.height > 0.86) continue
                run.stun = 0.52
                run.vx = run.x > x ? 6 : -6
                run.flock = Math.max(1, Math.floor(run.flock * 0.77))
                for (const [e, bird] of birds) if (bird.id >= run.flock - 1) commands.despawn(e)
            } else if (kind === "ramp") {
                if (dx > 2.45 || run.height > 1.35) continue
                leap(run, 14)
            } else run.broken++
            g.hit = true
            g.at = run.time
        }
    },
)

// Short-range repulsion in a uniform grid avoids testing every pair in the flock.
const positions = Array.from({ length: capacity }, (_, i) => formation(i))
const flock = system({ input: Res(Input), run: Res(Run), birds: Query(Mut(Friend)) }, ({ input, run, birds }) => {
    if (!input.dt) return
    const members = Array.from(birds, ([b]) => b)
    const cells = new Map()
    const key = (b) => Math.floor(b.x) + 128 * Math.floor(b.lag)
    for (const b of members) {
        const cell = key(b)
        if (!cells.has(cell)) cells.set(cell, [])
        cells.get(cell).push(b)
    }
    const dt = input.dt
    for (const b of members) {
        const [side, depth] = positions[b.id]
        const wave = Math.sin(run.time * 2.7 + b.id * 42)
        const center = run.x * (1 - 0.56 * Math.min(1, depth / 9))
        const target = clamp(center + side + wave * 0.245 - run.vx * Math.min(depth * 0.013, 0.195), -9.1, 9.1)
        const decay = 1 - Math.exp(-dt * 10)
        b.vx += ((target - b.x) * 5 - b.vx) * decay
        b.vz +=
            ((depth + 0.33 * Math.sin(b.id * 37 + run.time * 3) + 0.21 * Math.cos(b.id) - b.lag) * 5 - b.vz) * decay
        const cell = key(b)
        for (let j = -1; j <= 1; j++)
            for (let i = -1; i <= 1; i++) {
                const others = cells.get(cell + 128 * j + i)
                if (!others) continue
                for (const a of others) {
                    if (a.id >= b.id) continue
                    const dx = b.x - a.x,
                        dz = b.lag - a.lag
                    const r2 = dx * dx + dz * dz
                    if (r2 >= 0.45) continue
                    const impulse = Math.min(1.6, (0.67 / Math.sqrt(r2 + 0.001) - 1) * 42 * dt)
                    b.vx += dx * impulse
                    b.vz += dz * impulse
                    a.vx -= dx * impulse
                    a.vz -= dz * impulse
                }
            }
    }
    for (const b of members) {
        b.x = clamp(b.x + clamp(b.vx, -23, 23) * dt, -9.4, 9.4)
        b.lag = Math.max(0.65, b.lag + clamp(b.vz, -16, 16) * dt)
        b.hop = Math.max(0, b.hop - dt)
    }
})

export const DriftPlugin = plugin((app) => {
    app.addResource(Run())
    app.addResource(Input())
    app.addSystem(Startup, setup)
    app.addSystem(Update, steer)
    app.addSystem(Update, gates.after(steer))
    app.addSystem(Update, flock.after(gates))
})
