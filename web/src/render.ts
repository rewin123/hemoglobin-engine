import { Extract, Present, type App, type Plugin } from "./app.js"
import { component, bool, f32, i32, u32, type ComponentData, type ComponentType } from "./component.js"
import { Entity, Query, system } from "./system.js"

/** Local position, XYZ Euler angles in radians and scale. */
export const Transform = component(
    {
        x: f32,
        y: f32,
        z: f32,
        rx: f32,
        ry: f32,
        rz: f32,
        sx: f32,
        sy: f32,
        sz: f32,
    },
    { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1 },
)
export const Mesh = component({ id: u32 })
export const Material = component({ id: u32 })
export const Visibility = component({ visible: bool })

/** Vertical field of view in degrees. The highest priority active camera wins. */
export const Camera = component(
    { fov: f32, near: f32, far: f32, active: bool, priority: i32 },
    { fov: 55, near: 0.1, far: 2000, active: true, priority: 0 },
)
export const LightKind = Object.freeze({ Ambient: 0, Directional: 1, Point: 2, Spot: 3 })
export const Light = component(
    {
        kind: u32,
        color: u32,
        intensity: f32,
        distance: f32,
        decay: f32,
        angle: f32,
        penumbra: f32,
        shadow: bool,
    },
    {
        kind: LightKind.Point,
        color: 0xffffff,
        intensity: 1,
        distance: 0,
        decay: 2,
        angle: Math.PI / 3,
        penumbra: 0,
        shadow: false,
    },
)

type Column<T extends ComponentType> = ReadonlyMap<Entity, Readonly<ComponentData<T>>>

/** Complete snapshots, including on the first frame after a backend switch.
 * Keys are stable entity handles, never reusable integer slots. */
export interface RenderFrame {
    readonly index: number
    readonly transforms: Column<typeof Transform>
    readonly meshes: Column<typeof Mesh>
    readonly materials: Column<typeof Material>
    readonly visibility: Column<typeof Visibility>
    readonly cameras: Column<typeof Camera>
    readonly lights: Column<typeof Light>
    alive(entity: Entity): boolean
}

export interface RenderBackend {
    render(frame: RenderFrame): void | Promise<void>
    dispose?(): void
}

interface Output {
    backend?: RenderBackend
    frame?: RenderFrame
}
const outputs = new WeakMap<App, Output>()

/** The final stage runs after all simulation writes, including Last. */
export function RenderPlugin(): Plugin {
    return {
        name: "hb.render",
        build(app) {
            const output: Output = {}
            outputs.set(app, output)
            app.onClose(() => {
                outputs.delete(app)
                output.backend?.dispose?.()
            })
            let index = 0
            app.addSystem(
                Extract,
                system(
                    {
                        transforms: Query(Entity, Transform),
                        meshes: Query(Entity, Mesh),
                        materials: Query(Entity, Material),
                        visibility: Query(Entity, Visibility),
                        cameras: Query(Entity, Camera),
                        lights: Query(Entity, Light),
                    },
                    ({ transforms, meshes, materials, visibility, cameras, lights }) => {
                        output.frame = {
                            index: index++,
                            alive: (entity) => app.world.alive(entity),
                            transforms: new Map(transforms),
                            meshes: new Map(meshes),
                            materials: new Map(materials),
                            visibility: new Map(visibility),
                            cameras: new Map(cameras),
                            lights: new Map(lights),
                        }
                    },
                ),
            )
            app.addSystem(
                Present,
                system(() => output.backend?.render(output.frame!)),
            )
        },
    }
}

/** Stable for all systems in Render and Present. */
export function getRenderFrame(app: App): RenderFrame {
    const frame = outputs.get(app)?.frame
    if (!frame) throw new Error("No extracted render frame")
    return frame
}

export function getRenderBackend(app: App): RenderBackend | undefined {
    return outputs.get(app)?.backend
}

/** Transfer ownership to the app. Swap or disconnect between frames. */
export function setRenderBackend(app: App, backend: RenderBackend | undefined): void {
    if (app.running) throw new Error("Switch render backends between frames")
    if (!outputs.has(app)) app.add(RenderPlugin())
    const output = outputs.get(app)!
    const previous = output.backend
    if (previous === backend) return
    output.backend = backend
    previous?.dispose?.()
}
