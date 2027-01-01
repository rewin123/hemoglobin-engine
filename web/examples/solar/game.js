import {
    Camera, Commands, Light, LightKind, Mesh, Mut, Query, Res, ResMut, Startup, Transform, Update,
    Visibility, bool, bundle, component, f32, i32, plugin, resource, system, u32,
} from "../../dist/index.js"

export const Ship = component({ vx: f32(0), shields: i32(3), grace: f32(0) })
export const Target = component({ row: u32, ring: bool, passed: bool(false) })
export const Race = resource({
    distance: f32(0), speed: f32(28), rings: u32(0), streak: u32(0), points: u32(0),
})
export const Controls = resource({
    dt: f32(0), axis: f32(0), pointer: bool(false), aim: f32(0), narrow: f32(0), reset: bool(false),
})
export const Model = { ship: 1, ring: 2, barrier: 3 }

const count = 9, spacing = 23
const lanes = [0, -1, 0, 1, 1, 0, -1, -1, 0, 1, 0, -1, 0, 0, 1, 1, 0]

function place(row, ring) {
    const safe = lanes[row % lanes.length]
    const danger = safe === 0 ? (row % 4 ? -1 : 1) : 0
    return Transform({ x: (ring ? safe : danger) * 3.55, y: ring ? 1.65 : 0, z: -13 - spacing * row })
}

const obstacle = bundle((row, ring) => [
    Target({ row, ring }), place(row, ring),
    Visibility({ visible: true }), Mesh({ id: ring ? Model.ring : Model.barrier }),
])

const setupScene = system({ commands: Commands }, ({ commands }) => {
    commands.spawn(Ship(), Transform({ y: 1 }), Mesh({ id: Model.ship }))
    commands.spawn(Camera({ fov: 55, far: 112 }), Transform({ y: 4.3, z: 8.6, rx: -0.15 }))
    commands.spawn(Light({ kind: LightKind.Ambient, color: 0xc3caef, intensity: 1.5 }))
    commands.spawn(
        Light({ kind: LightKind.Directional, color: 0xffe6c6, intensity: 2.45 }),
        Transform({ rx: -0.9, ry: 0.6 }),
    )
})

const spawnTrack = system(Commands, commands => {
    for (let row = 0; row < count; row++) {
        commands.spawn(obstacle(row, true))
        commands.spawn(obstacle(row, false))
    }
})

const controlShip = system({
    input: Res(Controls),
    ships: Query(Mut(Ship), Mut(Transform)),
}, ({ input, ships }) => {
    const { dt } = input
    for (const [pilot, pos] of ships) {
        if (input.reset) {
            Object.assign(pilot, Ship().fields)
            pos.x = 0
        }
        if (pilot.shields <= 0 || !dt) continue
        pilot.grace = Math.max(0, pilot.grace - dt)
        const desired = input.pointer ? (input.aim - pos.x) * 11 : input.axis * 14
        pilot.vx += (Math.max(-15, Math.min(15, desired)) - pilot.vx) * (1 - Math.exp(-14 * dt))
        pos.x = Math.min(4.5, Math.max(-4.5, pos.x + pilot.vx * dt))
    }
})

const moveObstacles = system({
    input: Res(Controls),
    race: ResMut(Race),
    ships: Query(Ship),
    obstacles: Query(Mut(Target), Mut(Transform), Mut(Visibility)),
}, ({ input, race, ships, obstacles }) => {
    if (input.reset) {
        Object.assign(race, Race().fields)
        for (const [target, t, v] of obstacles) {
            target.row %= count
            target.passed = false
            Object.assign(t, place(target.row, target.ring).fields)
            v.visible = true
        }
    }
    const [[pilot]] = ships
    if (!input.dt || pilot.shields <= 0) return
    race.speed = Math.min(64, 28 + race.distance * 0.009)
    const step = input.dt * race.speed
    race.distance += step
    for (const [target, t, v] of obstacles) {
        t.z += step
        if (t.z <= 10) continue
        target.row += count
        t.z -= count * spacing
        t.x = place(target.row, target.ring).fields.x
        target.passed = false
        v.visible = true
    }
})

const collisions = system({
    race: ResMut(Race),
    ships: Query(Mut(Ship), Transform),
    obstacles: Query(Mut(Target), Transform, Mut(Visibility)),
}, ({ race, ships, obstacles }) => {
    const [[pilot, pos]] = ships
    if (pilot.shields <= 0) return
    for (const [target, t, v] of obstacles) {
        if (target.passed || t.z < 0) continue
        target.passed = true
        // Interpolate the ship position at the plane crossing, even on a slow frame.
        const x = pos.x - pilot.vx * t.z / race.speed
        const overlap = Math.abs(t.x - x)
        if (target.ring) {
            if (overlap < 1.62) {
                race.rings++
                race.streak++
                race.points += 100 * Math.min(5, race.streak)
                v.visible = false
            } else race.streak = 0
        } else if (overlap < 2.05 && pilot.grace <= 0) {
            pilot.shields--
            pilot.grace = 1.22
            race.streak = 0
            v.visible = false
        }
    }
}).after(controlShip)

const followCamera = system({
    input: Res(Controls),
    ships: Query(Ship, Transform),
    cameras: Query(Camera, Mut(Transform)),
}, ({ input, ships, cameras }) => {
    const [[pilot, pos]] = ships
    for (const [, camera] of cameras) {
        camera.x = pos.x * (0.57 + input.narrow * 0.24)
        camera.z = 8.6 + input.narrow * 7
        camera.y = 4.3 + input.narrow * 2.4
        camera.rz = -pilot.vx * 0.0025
    }
})

export const FlightPlugin = plugin(app => {
    app.addResource(Race())
    app.addResource(Controls())

    app.addSystem(Startup, setupScene)
    app.addSystem(Startup, spawnTrack)

    app.addSystem(Update, controlShip)
    app.addSystem(Update, moveObstacles)
    app.addSystem(Update, collisions.after(moveObstacles))
    app.addSystem(Update, followCamera.after(controlShip))
})
