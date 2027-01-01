import * as THREE from "three"
import { applyGlobal, restoreAutoUpdate } from "./three-affine.js"
import { Render, type App, type Plugin } from "./app.js"
import { component, bool, type ComponentData } from "./component.js"
import { RenderPlugin, getRenderBackend, getRenderFrame, LightKind, type RenderFrame } from "./render.js"
import { Entity, Query, system, type System } from "./system.js"
import { ThreeBackend } from "./three-backend.js"

/** Opt out per entity without losing other built-in transform channels. */
export const ThreeSync = component(
    { position: bool, rotation: bool, scale: bool, visibility: bool },
    { position: true, rotation: true, scale: true, visibility: true },
)

export type ThreeSystemName = "objects" | "cameras" | "lights" | "transforms" | "visibility" | "resize"
export type ThreeSystems = Readonly<Record<ThreeSystemName, System>>
export type ThreeSystemOptions = Partial<Record<ThreeSystemName, boolean | System>>
const suites = new WeakMap<App, ThreeSystems>()

export function getThreeSystems(app: App): ThreeSystems {
    const suite = suites.get(app)
    if (!suite) throw new Error("ThreeSystemsPlugin is not installed")
    return suite
}

function createLight(kind: number) {
    switch (kind) {
        case LightKind.Ambient:
            return new THREE.AmbientLight()
        case LightKind.Point:
            return new THREE.PointLight()
        case LightKind.Directional:
        case LightKind.Spot: {
            const light = kind === LightKind.Spot ? new THREE.SpotLight() : new THREE.DirectionalLight()
            light.position.set(0, 0, 0)
            light.target.position.set(0, 0, -1)
            light.add(light.target)
            return light
        }
        default:
            throw new RangeError("Unknown light kind " + kind)
    }
}

function lights(three: ThreeBackend, frame: RenderFrame) {
    for (const [e, spec] of frame.lights) {
        const light = three.managed(e, "light", spec.kind, () => createLight(spec.kind))
        if (!(light instanceof THREE.Light)) continue
        light.color.setHex(spec.color)
        light.intensity = spec.intensity
        light.castShadow = spec.shadow
        if (light instanceof THREE.PointLight || light instanceof THREE.SpotLight) {
            light.distance = spec.distance
            light.decay = spec.decay
        }
        if (light instanceof THREE.SpotLight) {
            light.angle = spec.angle
            light.penumbra = spec.penumbra
        }
    }
}

function cameras(three: ThreeBackend, frame: RenderFrame) {
    let selected: THREE.PerspectiveCamera | undefined
    let priority = -Infinity
    for (const [e, spec] of frame.cameras) {
        const camera = three.managed(e, "camera", 0, () => new THREE.PerspectiveCamera())
        if (!(camera instanceof THREE.PerspectiveCamera)) continue
        const { clientWidth, clientHeight } = three.renderer.domElement
        const aspect = three.autoResize && clientWidth && clientHeight ? clientWidth / clientHeight : camera.aspect
        if (
            camera.fov !== spec.fov ||
            camera.near !== spec.near ||
            camera.far !== spec.far ||
            camera.aspect !== aspect
        ) {
            camera.fov = spec.fov
            camera.near = spec.near
            camera.far = spec.far
            camera.aspect = aspect
            camera.updateProjectionMatrix()
        }
        if (spec.active && spec.priority > priority) {
            priority = spec.priority
            selected = camera
        }
    }
    three.selectCamera(selected)
}

function createSystems(app: App, options: ThreeSystemOptions): ThreeSystems {
    function current() {
        const backend = getRenderBackend(app)
        return backend instanceof ThreeBackend ? backend : undefined
    }
    function job(run: (three: ThreeBackend, frame: RenderFrame) => void) {
        return system(() => {
            const three = current()
            if (three) run(three, getRenderFrame(app))
        })
    }
    const enabled = (name: ThreeSystemName) => options[name] !== false
    const select = (name: ThreeSystemName, fallback: System) => {
        const override = options[name]
        return typeof override === "object" ? override : fallback
    }
    const prune = job((three, frame) => three.prune(frame))
    app.addSystem(Render, prune)
    const objects = select(
        "objects",
        job((three, frame) => three.syncObjects(frame)),
    ).after(prune)
    const afterObjects = (task: System) => task.after(enabled("objects") ? objects : prune)
    const cameraSystem = afterObjects(select("cameras", job(cameras)))
    const lightSystem = afterObjects(select("lights", job(lights)))
    function channel(
        name: ThreeSystemName,
        run: (
            object: THREE.Object3D,
            entity: Entity,
            frame: RenderFrame,
            flags?: Readonly<ComponentData<typeof ThreeSync>>,
        ) => void,
    ) {
        let task: System = system(Query(Entity, ThreeSync), (rows) => {
            const three = current()
            if (!three) return
            const frame = getRenderFrame(app)
            const flags = new Map(rows)
            if (name !== "transforms" || !frame.globalTransforms.size) {
                three.forEachObject((object, e) => run(object, e, frame, flags.get(e)))
                return
            }
            // A user can attach an already nested Three.js object before its parent.
            const pending = new Map<THREE.Object3D, Entity>()
            three.forEachObject((object, e) => pending.set(object, e))
            for (const object of pending.keys()) {
                const chain: THREE.Object3D[] = []
                for (let at: THREE.Object3D | null = object; at; at = at.parent) {
                    if (pending.has(at)) chain.push(at)
                }
                while (chain.length) {
                    const node = chain.pop()!
                    const e = pending.get(node)!
                    pending.delete(node)
                    run(node, e, frame, flags.get(e))
                }
            }
        })
        task = afterObjects(select(name, task))
        if (enabled("cameras")) task = task.after(cameraSystem)
        if (enabled("lights")) task = task.after(lightSystem)
        return task
    }
    const transforms = channel("transforms", (object, entity, frame, flags) => {
        const global = frame.globalTransforms.get(entity)
        if (global) return applyGlobal(object, global, flags)
        restoreAutoUpdate(object)
        const t = frame.transforms.get(entity)
        if (!t) return
        if (flags?.position !== false) object.position.set(t.x, t.y, t.z)
        if (flags?.rotation !== false) object.quaternion.set(t.qx, t.qy, t.qz, t.qw)
        if (flags?.scale !== false) object.scale.set(t.sx, t.sy, t.sz)
    })
    const visibility = channel("visibility", (object, entity, frame, flags) => {
        const v = frame.visibility.get(entity)
        if (v && flags?.visibility !== false) object.visible = v.visible
    })
    let resize = select(
        "resize",
        job((three) => three.resizeToCanvas()),
    )
    if (enabled("cameras")) resize = resize.after(cameraSystem)
    const suite = { objects, cameras: cameraSystem, lights: lightSystem, transforms, visibility, resize }
    for (const key of Object.keys(suite) as ThreeSystemName[]) {
        if (enabled(key)) app.addSystem(Render, suite[key])
    }
    return Object.freeze(suite)
}

/** Install only the ECS integration. It sleeps while a different backend is active. */
export function ThreeSystemsPlugin(options: ThreeSystemOptions = {}): Plugin {
    return {
        name: "hb.three.systems",
        build(app) {
            app.add(RenderPlugin())
            suites.set(app, createSystems(app, options))
            app.onClose(() => {
                suites.delete(app)
            })
        },
    }
}
