import { PostUpdate, type Plugin } from "./app.js"
import { component, f32, type ComponentData, type ReadComponent } from "./component.js"
import { Transform, type Vec3 } from "./native.js"
import { ChildOf } from "./relations.js"
import { Commands, Entity, Query, insertRows, system } from "./system.js"

/** Affine columns X, Y, Z and translation, in the same order as Blood. */
export const GlobalTransform = component({
    xx: f32(1), xy: f32(0), xz: f32(0),
    yx: f32(0), yy: f32(1), yz: f32(0),
    zx: f32(0), zy: f32(0), zz: f32(1),
    x: f32(0), y: f32(0), z: f32(0),
})

type Affine = ComponentData<typeof GlobalTransform>
type Local = ReadComponent<typeof Transform>
const axes = Object.keys(GlobalTransform.schema) as (keyof Affine)[]
const identity = GlobalTransform().fields as Affine

function vector(g: Affine, x: number, y: number, z: number): Vec3 {
    return {
        x: g.xx * x + g.yx * y + g.zx * z,
        y: g.xy * x + g.yy * y + g.zy * z,
        z: g.xz * x + g.yz * y + g.zz * z,
    }
}

export function transformPoint(g: Readonly<Affine>, point: Readonly<Vec3>): Vec3 {
    const v = vector(g, point.x, point.y, point.z)
    return { x: v.x + g.x, y: v.y + g.y, z: v.z + g.z }
}

function compose(g: Affine, t: Local): Affine {
    const { qx: x, qy: y, qz: z, qw: w, sx, sy, sz } = t
    const a = vector(g, (1 - 2 * (y*y + z*z)) * sx, 2 * (x*y + w*z) * sx, 2 * (x*z - w*y) * sx)
    const b = vector(g, 2 * (x*y - w*z) * sy, (1 - 2 * (x*x + z*z)) * sy, 2 * (y*z + w*x) * sy)
    const c = vector(g, 2 * (x*z + w*y) * sz, 2 * (y*z - w*x) * sz, (1 - 2 * (x*x + y*y)) * sz)
    const result = { xx: a.x, xy: a.y, xz: a.z, yx: b.x, yy: b.y, yz: b.z,
        zx: c.x, zy: c.y, zz: c.z, ...transformPoint(g, t) }
    // Round once per edge so that reading the packed result back is a no-op.
    for (const key of axes) result[key] = Math.fround(result[key])
    return result
}

/** Resolve each parent chain once, including intermediate nodes without Transform. */
export const propagateTransforms = system(
    {
        transforms: Query(Entity, Transform),
        edges: Query(Entity, ChildOf),
        globals: Query(Entity, GlobalTransform),
        commands: Commands,
    },
    ({ transforms, edges, globals, commands }) => {
        const locals = new Map<number, Local>()
        const parents = new Map<number, number>()
        const previous = new Map<number, Affine>()
        for (const [e, local] of transforms) locals.set(e.index, local)
        for (const [e, edge] of edges) parents.set(e.index, edge.parentIndex)
        for (const [e, global] of globals) {
            if (locals.has(e.index)) previous.set(e.index, global)
            else commands.remove(e, GlobalTransform)
        }
        const computed = new Map<number, Affine>()
        const changed = new Map<number, Affine>()
        const path: number[] = []
        for (const slot of locals.keys()) {
            let at: number | undefined = slot
            while (at !== undefined && !computed.has(at)) {
                path.push(at)
                at = parents.get(at)
            }
            let global = at === undefined ? identity : computed.get(at)!
            while (path.length) {
                const index = path.pop()!
                const local = locals.get(index)
                if (local) {
                    global = compose(global, local)
                    const old = previous.get(index)
                    if (!old || axes.some(key => global[key] !== old[key])) changed.set(index, global)
                }
                computed.set(index, global)
            }
        }
        if (changed.size) commands[insertRows](GlobalTransform, changed)
    },
)

export const HierarchyPlugin: Plugin = {
    name: "hb.hierarchy",
    build(app) {
        app.addSystem(PostUpdate, propagateTransforms)
    },
}
