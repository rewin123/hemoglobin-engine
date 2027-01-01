import { LinearVelocity, Mut, Query, Transform, system } from "hemoglobin-engine"

export const nudge = system(Query(Mut(Transform), LinearVelocity), (rows) => {
    for (const [t, v] of rows) t.translation.y += v.y
}).inWorker(import.meta.url, "nudge")
