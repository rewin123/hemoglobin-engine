import { createWorld, type World } from "./index.js"
import { Schedule, prepareSchedule, runSchedule } from "./schedule.js"
import type { ResourceValue } from "./resource.js"
import type { System } from "./system.js"
import type { WasmSource } from "./wasm.js"

export const PreStartup = "PreStartup", Startup = "Startup", PostStartup = "PostStartup"
export const First = "First", PreUpdate = "PreUpdate", Update = "Update", PostUpdate = "PostUpdate", Last = "Last"
export const Extract = "Extract", Render = "Render", Present = "Present"
const startup = [PreStartup, Startup, PostStartup] as const
const frame = [First, PreUpdate, Update, PostUpdate, Last, Extract, Render, Present] as const
const stages = [...startup, ...frame]
export type Stage = typeof stages[number]

export interface Plugin {
    /** Use a stable name for factories returning a fresh object on every call. */
    readonly name?: string
    build(app: App): void
}

const pluginTypes = new WeakMap<object, object>()

/** Plain plugins can be passed directly to add. Configured plugins share a key per declaration. */
export function plugin<A extends unknown[], R>(
    build: (app: App, ...args: A) => R & (Extract<R, PromiseLike<unknown>> extends never ? unknown : never),
): A extends [] ? Plugin : (...args: A) => Plugin
export function plugin<A extends unknown[]>(build: (app: App, ...args: A) => unknown): unknown {
    const make = (...args: A): Plugin => {
        const value = { build: (app: App) => build(app, ...args) }
        pluginTypes.set(value, make)
        return value
    }
    // A callable also supports default/optional arguments without guessing arity from Function.length.
    const factory = Object.assign(make, { build })
    pluginTypes.set(factory, make)
    return factory
}

function pluginKey(plugin: Plugin): string | object {
    const key = pluginTypes.get(plugin)
    if (key) return key
    const prototype = Object.getPrototypeOf(plugin)
    return plugin.name ?? (prototype && prototype !== Object.prototype ? prototype : plugin)
}

type Synchronous<P extends Plugin> = Extract<ReturnType<P["build"]>, PromiseLike<unknown>> extends never ? P : never
type Prepared = ReturnType<Schedule[typeof prepareSchedule]>

/** Owns its world. Add plugins and systems before the first frame. */
export class App {
    readonly #plugins = new Set<string | object>()
    readonly #schedules = new Map<Stage, Schedule>()
    #plan?: { startup: Prepared[], frame: Prepared[] }
    readonly #cleanup: (() => void)[] = []
    #building = false
    #running = false
    #failed = false
    #closed = false

    constructor(readonly world: World) {}

    static async new(source?: WasmSource): Promise<App> {
        return new App(await createWorld(source))
    }

    #checkOpen() {
        if (this.#closed) throw new Error("App is closed")
        if (this.#failed) throw new Error("Plugin build failed, close this App")
    }

    #checkConfigurable() {
        this.#checkOpen()
        if (this.#plan) throw new Error("Configure the App before the first update")
    }

    hasPlugin(plugin: Plugin): boolean {
        return this.#plugins.has(pluginKey(plugin))
    }

    /** Install once per name, class or plain object, including nested dependencies. */
    add<P extends Plugin>(plugin: P & Synchronous<P>): this {
        this.#checkConfigurable()
        const key = pluginKey(plugin)
        if (this.#plugins.has(key)) return this
        this.#plugins.add(key)
        const nested = this.#building
        this.#building = true
        try {
            const result: unknown = plugin.build(this)
            if (result && typeof (result as PromiseLike<unknown>).then === "function") {
                void Promise.resolve(result).catch(() => {})
                throw new TypeError("Plugin build must be synchronous")
            }
        } catch (error) {
            // A build may already have populated the world or installed dependencies.
            this.#failed = true
            throw error
        } finally {
            this.#building = nested
        }
        return this
    }

    addResource(value: ResourceValue): this {
        this.#checkConfigurable()
        this.world.insertResource(value)
        return this
    }

    addSystem(stage: Stage, job: System): this {
        this.#checkConfigurable()
        if (!stages.includes(stage)) throw new RangeError("Unknown stage")
        if (!this.#schedules.has(stage)) this.#schedules.set(stage, new Schedule())
        this.#schedules.get(stage)!.add(job)
        return this
    }

    /** Execute startup once, then one frame. Concurrent frames are rejected. */
    async update(): Promise<void> {
        this.#checkOpen()
        if (this.#building) throw new Error("Cannot update during plugin build")
        if (this.#running) throw new Error("App is already running")
        this.#running = true
        try {
            await this.world[runSchedule](async start => {
                const plan = this.#plan ??= { startup: this.#prepare(startup), frame: this.#prepare(frame) }
                while (plan.startup.length) {
                    await plan.startup[0](start)
                    plan.startup.shift()
                }
                for (const stage of plan.frame) await stage(start)
            })
        } finally {
            this.#running = false
        }
    }

    #prepare(stages: readonly Stage[]): Prepared[] {
        const plan: Prepared[] = []
        for (const stage of stages) {
            const schedule = this.#schedules.get(stage)
            if (schedule) plan.push(schedule[prepareSchedule]())
        }
        return plan
    }

    /** Default headless runner. Use update() directly in a game or browser loop. */
    run(): Promise<void> {
        return this.update()
    }

    /** Register synchronous cleanup in reverse order of installation. */
    onClose(dispose: () => void): this {
        this.#checkOpen()
        this.#cleanup.push(dispose)
        return this
    }

    get running() { return this.#running }

    close(): void {
        if (this.#closed) return
        if (this.#running || this.#building) throw new Error("Cannot close while updating or building")
        this.world.close()
        this.#closed = true
        this.#plugins.clear()
        this.#schedules.clear()
        this.#plan = undefined
        const errors = []
        while (this.#cleanup.length) {
            try { this.#cleanup.pop()!() } catch (error) { errors.push(error) }
        }
        if (errors.length) throw new AggregateError(errors, "App cleanup failed")
    }
}
