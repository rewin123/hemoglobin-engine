import type { App, Plugin } from "./app.js"
import { getRenderBackend, setRenderBackend } from "./render.js"
import { ThreeBackend, type ThreeOptions } from "./three-backend.js"
import { ThreeSystemsPlugin, type ThreeSystemOptions } from "./three-systems.js"

export * as THREE from "three"
export { ThreeBackend, type ThreeOptions } from "./three-backend.js"
export {
    ThreeSystemsPlugin,
    ThreeSync,
    getThreeSystems,
    type ThreeSystems,
    type ThreeSystemOptions,
} from "./three-systems.js"

export function getThree(app: App): ThreeBackend {
    const backend = getRenderBackend(app)
    if (!(backend instanceof ThreeBackend)) throw new Error("No Three.js backend installed")
    return backend
}

export function ThreeRenderPlugin(options: ThreeOptions & { systems?: ThreeSystemOptions | false } = {}): Plugin {
    return {
        name: "hb.three",
        build(app) {
            setRenderBackend(app, new ThreeBackend(options))
            if (options.systems !== false) app.add(ThreeSystemsPlugin(options.systems))
        },
    }
}
