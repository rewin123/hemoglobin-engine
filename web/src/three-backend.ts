import * as THREE from "three"
import { restoreAutoUpdate } from "./three-affine.js"
import type { RenderBackend, RenderFrame } from "./render.js"
import type { Entity } from "./system.js"

export interface ThreeOptions {
    canvas?: THREE.WebGLRendererParameters["canvas"]
    parameters?: THREE.WebGLRendererParameters
    /** Injected renderer, scene, camera and user assets remain caller-owned. */
    renderer?: THREE.WebGLRenderer
    scene?: THREE.Scene
    camera?: THREE.Camera
    /** Set false for manual sizing, e.g. offscreen targets or multiple viewports. */
    autoResize?: boolean
    pixelRatio?: number | (() => number)
    onResize?(width: number, height: number, ratio: number, three: ThreeBackend): void
    /** Optional mapping for portable Mesh / Material IDs. May return a whole native subtree. */
    createObject?(entity: Entity, mesh: number, material: number | undefined, three: ThreeBackend): THREE.Object3D
    releaseObject?(object: THREE.Object3D, entity: Entity): void
    /** Replace the entire draw call, for example with EffectComposer.render(). */
    draw?(three: ThreeBackend, frame: RenderFrame): void | Promise<void>
}

interface Binding {
    object: THREE.Object3D
    /** Absent on objects attached explicitly by the game. */
    kind?: "mesh" | "camera" | "light"
    key?: number
    material?: number
    geometry?: THREE.BufferGeometry
    surface?: THREE.Material | THREE.Material[]
}

/** Native Three.js instances. ECS bindings are optional, scene.add works as usual. */
export class ThreeBackend implements RenderBackend {
    /** Optional shared assets for ECS Mesh and Material IDs. The game owns these resources. */
    readonly geometries = new Map<number, THREE.BufferGeometry>()
    readonly materials = new Map<number, THREE.Material | THREE.Material[]>()
    readonly THREE = THREE
    readonly renderer: THREE.WebGLRenderer
    scene: THREE.Scene
    camera: THREE.Camera
    autoResize: boolean
    pixelRatio: NonNullable<ThreeOptions["pixelRatio"]>
    draw: NonNullable<ThreeOptions["draw"]>
    onResize?: ThreeOptions["onResize"]
    createObject?: ThreeOptions["createObject"]
    releaseObject?: ThreeOptions["releaseObject"]

    readonly #ownsRenderer: boolean
    readonly #bindings = new Map<Entity, Binding>()
    readonly #owners = new WeakMap<THREE.Object3D, Entity>()
    readonly #cleanup: (() => void)[] = []
    #defaultCamera?: THREE.Camera
    #selected?: THREE.Camera
    #sizedCamera?: THREE.Camera
    #disposed = false
    #width = 0
    #height = 0
    #ratio = 0

    constructor(options: ThreeOptions = {}) {
        this.#ownsRenderer = !options.renderer
        this.renderer =
            options.renderer ??
            new THREE.WebGLRenderer({
                antialias: true,
                ...options.parameters,
                canvas: options.canvas ?? options.parameters?.canvas,
            })
        this.scene = options.scene ?? new THREE.Scene()
        this.camera = options.camera ?? new THREE.PerspectiveCamera(55, 1, 0.1, 2000)
        if (!options.camera) this.camera.position.z = 5
        this.autoResize = options.autoResize ?? this.#ownsRenderer
        this.pixelRatio = options.pixelRatio ?? (() => Math.min(globalThis.devicePixelRatio || 1, 2))
        this.onResize = options.onResize
        this.createObject = options.createObject
        this.releaseObject = options.releaseObject
        this.draw = options.draw ?? (({ renderer, scene, camera }) => renderer.render(scene, camera))
    }

    /** Keep an existing parent, or insert the object at the root of the native scene. */
    attach<T extends THREE.Object3D>(entity: Entity, object: T): T {
        this.#checkOpen()
        const owner = this.#owners.get(object)
        if (owner && owner !== entity) throw new Error("Object already bound to another entity")
        if (owner === entity) return object
        this.detach(entity)
        if (!object.parent) this.scene.add(object)
        this.#bindings.set(entity, { object })
        this.#owners.set(object, entity)
        return object
    }

    getObject(entity: Entity): THREE.Object3D | undefined {
        return this.#bindings.get(entity)?.object
    }

    detach(entity: Entity): THREE.Object3D | undefined {
        const binding = this.#bindings.get(entity)
        if (!binding) return
        const { object } = binding
        this.#bindings.delete(entity)
        this.#owners.delete(object)
        restoreAutoUpdate(object)
        object.removeFromParent()
        if (binding.kind === "light" && object instanceof THREE.Light) object.dispose()
        this.releaseObject?.(object, entity)
        return object
    }

    resize(width: number, height: number, ratio = this.#pixelRatio()): void {
        this.#checkOpen()
        if (![width, height, ratio].every((n) => Number.isFinite(n) && n > 0))
            throw new RangeError("Invalid render size")
        this.renderer.setPixelRatio(ratio)
        this.renderer.setSize(width, height, false)
        if (this.camera instanceof THREE.PerspectiveCamera) {
            this.camera.aspect = width / height
            this.camera.updateProjectionMatrix()
        }
        this.onResize?.(width, height, ratio, this)
        this.#sizedCamera = this.camera
        this.#width = width
        this.#height = height
        this.#ratio = ratio
    }

    #pixelRatio() {
        return typeof this.pixelRatio === "function" ? this.pixelRatio() : this.pixelRatio
    }

    #checkOpen() {
        if (this.#disposed) throw new Error("Three backend is disposed")
    }

    resizeToCanvas(): void {
        if (!this.autoResize) return
        const { clientWidth: width, clientHeight: height } = this.renderer.domElement
        const ratio = this.#pixelRatio()
        if (
            width &&
            height &&
            (width !== this.#width ||
                height !== this.#height ||
                ratio !== this.#ratio ||
                this.camera !== this.#sizedCamera)
        ) {
            this.resize(width, height, ratio)
        }
    }

    /** Explicit attachments take precedence over automatic factories. */
    managed(
        entity: Entity,
        kind: NonNullable<Binding["kind"]>,
        key: number,
        create: () => THREE.Object3D,
        material?: number,
    ): THREE.Object3D {
        const previous = this.#bindings.get(entity)
        if (previous) {
            if (!previous.kind) return previous.object
            if (previous.kind !== kind) throw new Error("Use separate entities for a mesh, a light and a camera")
            if (previous.key === key && previous.material === material) return previous.object
            this.detach(entity)
        }
        const object = this.attach(entity, create())
        this.#bindings.set(entity, { object, kind, key, material })
        return object
    }

    forEachObject(visit: (object: THREE.Object3D, entity: Entity) => void): void {
        for (const [e, { object }] of this.#bindings) visit(object, e)
    }

    selectCamera(camera?: THREE.Camera): void {
        if (camera) {
            if (this.camera !== this.#selected) this.#defaultCamera = this.camera
            this.camera = camera
        } else if (this.camera === this.#selected && this.#defaultCamera) {
            this.camera = this.#defaultCamera
        }
        this.#selected = camera
    }

    prune(frame: RenderFrame): void {
        for (const [e, { kind }] of this.#bindings) {
            if (
                !frame.alive(e) ||
                (kind === "mesh" && !frame.meshes.has(e)) ||
                (kind === "camera" && !frame.cameras.has(e)) ||
                (kind === "light" && !frame.lights.has(e))
            )
                this.detach(e)
        }
    }

    syncObjects(frame: RenderFrame): void {
        const create = this.createObject
        for (const [e, { id }] of frame.meshes) {
            const material = frame.materials.get(e)?.id
            if (create) {
                this.managed(e, "mesh", id, () => create(e, id, material, this), material)
                continue
            }
            const geo = this.geometries.get(id)
            const surface = this.materials.get(material ?? 0)
            if (geo && surface) {
                const binding = this.#bindings.get(e)
                if (binding?.kind === "mesh" && (binding.geometry !== geo || binding.surface !== surface)) {
                    this.detach(e)
                }
                this.managed(e, "mesh", id, () => new THREE.Mesh(geo, surface), material)
                const current = this.#bindings.get(e)!
                current.geometry = geo
                current.surface = surface
            } else if (this.#bindings.get(e)?.kind === "mesh") this.detach(e)
        }
    }

    render(frame: RenderFrame) {
        this.#checkOpen()
        return this.draw(this, frame)
    }

    /** Release resources that you own, including textures, passes, controls or listeners. */
    onDispose(cleanup: () => void): void {
        this.#checkOpen()
        this.#cleanup.push(cleanup)
    }

    dispose(): void {
        if (this.#disposed) return
        this.#disposed = true
        const errors = []
        for (const entity of this.#bindings.keys()) {
            try {
                this.detach(entity)
            } catch (error) {
                errors.push(error)
            }
        }
        while (this.#cleanup.length) {
            try {
                this.#cleanup.pop()!()
            } catch (error) {
                errors.push(error)
            }
        }
        if (this.#ownsRenderer) this.renderer.dispose()
        if (errors.length) throw new AggregateError(errors, "Three cleanup failed")
    }
}
