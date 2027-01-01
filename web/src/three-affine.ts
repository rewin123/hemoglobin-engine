import * as THREE from "three"
import type { ComponentData } from "./component.js"
import type { GlobalTransform } from "./hierarchy.js"
import type { ThreeSync } from "./three-systems.js"

const overridden = new WeakSet<THREE.Object3D>()
const matrix = new THREE.Matrix4(), scratch = new THREE.Matrix4()
const position = new THREE.Vector3(), rotation = new THREE.Quaternion(), scale = new THREE.Vector3()

/** Release only overrides introduced by ECS, including on explicit detach. */
export function restoreAutoUpdate(object: THREE.Object3D) {
    if (overridden.delete(object)) object.matrixAutoUpdate = true
}

export function applyGlobal(
    object: THREE.Object3D,
    g: Readonly<ComponentData<typeof GlobalTransform>>,
    flags?: Readonly<ComponentData<typeof ThreeSync>>,
) {
    matrix.set(
        g.xx, g.yx, g.zx, g.x,
        g.xy, g.yy, g.zy, g.y,
        g.xz, g.yz, g.zz, g.z,
        0, 0, 0, 1,
    )
    // Explicitly attached objects can already have a native parent.
    if (object.parent && !(object.parent instanceof THREE.Scene)) {
        object.parent.updateWorldMatrix(true, false)
        matrix.premultiply(scratch.copy(object.parent.matrixWorld).invert())
    }
    matrix.decompose(position, rotation, scale)
    // Decomposing a collapsed axis may produce an undefined orientation.
    if (!Number.isFinite(rotation.w)) rotation.identity()
    if (flags?.position !== false) object.position.copy(position)
    if (flags?.rotation !== false) object.quaternion.copy(rotation)
    if (flags?.scale !== false) object.scale.copy(scale)
    restoreAutoUpdate(object)
    if (flags && (!flags.position || !flags.rotation || !flags.scale)) return
    object.matrix.copy(matrix)
    object.matrixWorldNeedsUpdate = true
    // Three's automatic TRS composition would lose the shear. Keep ordinary
    // objects under normal Three.js control whenever TRS can represent the pose.
    scratch.compose(position, rotation, scale)
    if (object.matrixAutoUpdate && matrix.elements.some((n, i) => Math.abs(n - scratch.elements[i]) > 1e-6)) {
        overridden.add(object)
        object.matrixAutoUpdate = false
    }
}
