import { threadId } from "node:worker_threads"
import { Mut, Query, Res, ResMut, component, resource, i32, system } from "hemoglobin-engine"

export const Distance = resource({ value: i32(0), thread: i32(0) })
export const Speed = resource({ value: i32(3) })
export const Point = component({ x: i32(0) })
export const advance = system({
    speed: Res(Speed), points: Query(Mut(Point)), distance: ResMut(Distance),
}, ({ speed, distance, points }) => {
    if (!Object.isFrozen(speed)) throw new Error("Mutable worker read")
    distance.value += speed.value
    distance.thread = threadId
    for (const [pos] of points) pos.x += distance.value
}).inWorker(import.meta.url, "advance")
