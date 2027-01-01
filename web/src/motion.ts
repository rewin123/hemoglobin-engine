import { f32 } from "./component.js"
import { Transform, LinearVelocity, LinearRotation } from "./native.js"
import { Res, resource } from "./resource.js"
import { Mut, Query, nativeSystem } from "./system.js"

export const DeltaTime = resource({ seconds: f32(0) })

/** Integrate translation and local rotation in Blood, without transferring any rows. */
export const linearMotion = nativeSystem(
    [Res(DeltaTime), Query(Mut(Transform), LinearVelocity), Query(Mut(Transform), LinearRotation)],
    (storage, resources) => {
        const dt = resources.get(DeltaTime)
        if (!dt) throw new Error("Missing resource DeltaTime")
        storage.motion(dt.seconds as number)
    },
)
