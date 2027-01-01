import { threadId } from "node:worker_threads"
import { component, i32, mut, query, system, entity } from "hemoglobin-engine"

export const Left = component({ thread: i32, value: i32 })
export const Right = component({ thread: i32, value: i32 })
export const Shared = component({ value: i32 })

function task(type, name) {
    return system(query(mut(type), Shared, entity), query(type, entity), async (writes, reads) => {
        for (const [output, input, id] of writes) {
            output.thread = threadId
            output.value += input.value
            const [[again, token]] = reads
            if (id !== token || !Object.isFrozen(again) || again.value !== output.value) {
                throw new Error("Broken query alias")
            }
        }
    }).inWorker(import.meta.url, name)
}
export const left = task(Left, "left")
export const right = task(Right, "right")
export const broken = system(query(mut(Left)), rows => {
    for (const [l] of rows) l.value = 99
    throw new Error("Worker interrupted")
}).inWorker(import.meta.url, "broken")

export const changedWorker = system(query(mut(Left)).changed(Shared), rows => {
    for (const [l] of rows) {
        l.value++
        l.thread = threadId
    }
}).inWorker(import.meta.url, "changedWorker")
