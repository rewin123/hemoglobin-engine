import {
    Camera,
    Light,
    LightKind,
    Mesh,
    Mut,
    Query,
    Transform,
    Update,
    Visibility,
    bool,
    component,
    f32,
    i32,
    system,
    u32,
} from "../../dist/index.js"

export const Ship = component({ vx: f32, shields: i32, grace: f32 })
export const Race = component({ distance: f32, speed: f32, rings: u32, streak: u32, points: u32 })
export const Target = component({ row: u32, ring: bool, passed: bool })
export const Model = { ship: 1, ring: 2, barrier: 3 }
const count = 9,
    spacing = 23
const lanes = [0, -1, 0, 1, 1, 0, -1, -1, 0, 1, 0, -1, 0, 0, 1, 1, 0]

function place(row, ring) {
    const safe = lanes[row % lanes.length]
    const danger = safe === 0 ? (row % 4 ? -1 : 1) : 0
    return Transform({ x: (ring ? safe : danger) * 3.55, y: ring ? 1.65 : 0, z: -13 - spacing * row })
}

/** Plain inputs and events keep the rules independent of the display and the DOM. */
export function FlightPlugin(input, events) {
    return {
        name: "solar.flight",
        build(app) {
            const world = app.world
            world.spawn(Ship({ vx: 0, shields: 3, grace: 0 }), Transform({ y: 1 }), Mesh({ id: Model.ship }))
            world.spawn(Race({ distance: 0, speed: 28, rings: 0, streak: 0, points: 0 }))
            world.spawn(Camera({ fov: 55, far: 112 }), Transform({ y: 4.3, z: 8.6, rx: -0.15 }))
            world.spawn(Light({ kind: LightKind.Ambient, color: 0xc3caef, intensity: 1.5 }))
            world.spawn(
                Light({ kind: LightKind.Directional, color: 0xffe6c6, intensity: 2.45 }),
                Transform({ rx: -0.9, ry: 0.6 }),
            )
            for (let row = 0; row < count; row++)
                for (const ring of [true, false]) {
                    world.spawn(
                        Target({ row, ring, passed: false }),
                        place(row, ring),
                        Visibility({ visible: true }),
                        Mesh({ id: ring ? Model.ring : Model.barrier }),
                    )
                }

            app.addSystem(
                Update,
                system(
                    {
                        ships: Query(Mut(Ship), Mut(Transform)),
                        race: Query(Mut(Race)),
                        obstacles: Query(Mut(Target), Mut(Transform), Mut(Visibility)),
                        cameras: Query(Camera, Mut(Transform)),
                    },
                    ({ ships, race, obstacles, cameras }) => {
                        const [[pilot, pos]] = ships
                        const [[run]] = race
                        const dt = input.dt
                        if (input.reset) {
                            Object.assign(pilot, { vx: 0, shields: 3, grace: 0 })
                            Object.assign(run, { distance: 0, speed: 28, rings: 0, streak: 0, points: 0 })
                            pos.x = 0
                            for (const [target, t, v] of obstacles) {
                                target.row %= count
                                target.passed = false
                                Object.assign(t, place(target.row, target.ring).fields)
                                v.visible = true
                            }
                            input.reset = false
                        }
                        if (pilot.shields > 0 && dt > 0) {
                            run.speed = Math.min(64, 28 + run.distance * 0.009)
                            run.distance += dt * run.speed
                            pilot.grace = Math.max(0, pilot.grace - dt)
                            const desired = input.aim == null ? input.axis * 14 : (input.aim - pos.x) * 11
                            pilot.vx += (Math.max(-15, Math.min(15, desired)) - pilot.vx) * (1 - Math.exp(-14 * dt))
                            pos.x = Math.min(4.5, Math.max(-4.5, pos.x + pilot.vx * dt))
                            for (const [target, t, v] of obstacles) {
                                const previous = t.z
                                t.z += dt * run.speed
                                if (!target.passed && t.z >= 0) {
                                    target.passed = true
                                    // Compare at the plane crossing, even if a slow frame skipped over z = 0.
                                    const x = pos.x - (pilot.vx * dt * t.z) / Math.max(0.001, t.z - previous)
                                    const overlap = Math.abs(t.x - x)
                                    if (target.ring) {
                                        if (overlap < 1.62) {
                                            run.rings++
                                            run.streak++
                                            const gain = 100 * Math.min(5, run.streak)
                                            run.points += gain
                                            v.visible = false
                                            events("ring", gain)
                                        } else run.streak = 0
                                    } else if (overlap < 2.05 && pilot.grace <= 0) {
                                        pilot.shields--
                                        pilot.grace = 1.22
                                        run.streak = 0
                                        v.visible = false
                                        events(pilot.shields ? "hit" : "end")
                                    }
                                }
                                if (t.z > 10) {
                                    target.row += count
                                    t.z -= count * spacing
                                    t.x = place(target.row, target.ring).fields.x
                                    target.passed = false
                                    v.visible = true
                                }
                            }
                        }
                        for (const [, camera] of cameras) {
                            camera.x = pos.x * (0.57 + input.narrow * 0.24)
                            camera.z = 8.6 + input.narrow * 7
                            camera.y = 4.3 + input.narrow * 2.4
                            camera.rz = -pilot.vx * 0.0025
                        }
                    },
                ),
            )
        },
    }
}
