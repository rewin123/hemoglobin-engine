import { simulation } from "./simulation.js"

export const width = 42, height = 22
export const doors = [8,13].flatMap(y => [5,15,25,36].map(x => width*y+x))
export const gate = [9,10,11,12].map(y => width*y+30)
export const breach = 10*width+40
export const stepSize = 1/90
const count = width*height

const base = `@derive(System)
pub fn breathe(cells: Query<(Mut<Air>, Flow)>, dt: f32) {
    cells.each { mut a, f =>
        let keep = 1.0 - a.leak * dt * 32.0
        a.o2 = (a.o2 + f.o2) * keep
        a.n2 = (a.n2 + f.n2) * keep
        a.co2 = (a.co2 + f.co2) * keep
        a.o2 += (21.0 - a.o2) * dt * 0.025
        a.n2 += (80.0 - a.n2) * dt * 0.025
        a.co2 *= 1.0 - dt * 0.025
    }
}`

export const mods = [
    { name: "Standard", detail: "Slow resupply after repairs" },
    { name: "Rapid Patch", detail: "Seals the leak and restores air pressure", url: new URL("./rapid-patch.blood.txt", import.meta.url) },
    { name: "Closed Loop", detail: "Recycle CO₂ into oxygen", url: new URL("./closed-loop.blood.txt", import.meta.url) },
]

function floor(x,y) {
    if (x<1 || x>=width-1 || y<1 || y>=height-1) return false
    if (y===8 || y===13) return doors.includes(y*width+x)
    return y>8 && y<13 || (x!==10 && x!==20 && x!==31)
}

export async function atmosphere() {
    // A compact row per habitable tile. Walls have no gas inventory.
    const tiles = [], row = new Int32Array(count).fill(-1)
    const edges = []
    for (let i=0; i<count; i++) {
        if (!floor(i%width,Math.floor(i/width))) continue
        row[i] = tiles.length
        tiles.push(i)
        for (const neighbor of [i-1, i-width]) {
            if (row[neighbor] >= 0) edges.push([neighbor,i])
        }
    }
    const model = await simulation(tiles.length,base,{Air:["o2","n2","co2","leak"],Flow:["o2","n2","co2"]})
    const air = model.data("Air"), flow = model.data("Flow")
    const pressure = new Float32Array(count)
    const closed = new Set()
    for (const i of tiles) {
        const at = row[i]*4
        air[at] = 21
        air[at+1] = 80
        pressure[i] = 101
    }
    const hole = 4*row[breach]+3
    let selected = 0, lastLoad
    return {
        pressure, tiles, closed, row, air,
        get leaking() { return air[hole] !== 0 },
        get lastLoad() { return lastLoad },
        get mod() { return selected },
        puncture(open) { air[hole] = open ? 1 : 0 },
        toggle(tile) {
            if (!gate.includes(tile) && !doors.includes(tile)) return
            const shut = !closed.has(tile)
            for (const i of gate.includes(tile) ? gate : [tile]) {
                if (shut) closed.add(i)
                else closed.delete(i)
            }
        },
        async load(index, signal) {
            const url = mods[index].url
            let source = base, download
            if (url) {
                const response = await fetch(url,{signal})
                if (!response.ok) throw new Error("Mod download failed")
                source = await response.text()
                if (url.protocol === "https:" || url.protocol === "http:") {
                    download = { file: url.pathname.split("/").pop(), status: response.status }
                }
            }
            signal?.throwIfAborted()
            const wasmBytes = model.replace(source)
            // Publish the receipt only after the new system is active.
            lastLoad = download && { ...download, wasmBytes }
            selected = index
        },
        step(people) {
            flow.fill(0)
            // Fixed dt. Outflow through four edges is bounded by 4*18/90 of each gas.
            for (const [i,j] of edges) {
                if (closed.has(i) || closed.has(j)) continue
                const a = row[i], b = row[j]
                for (let k=0;k<3;k++) {
                    const transfer = (air[4*a+k]-air[4*b+k]) * (18*stepSize)
                    flow[3*a+k] -= transfer
                    flow[3*b+k] += transfer
                }
            }
            for (const person of people) {
                const tile = Math.floor(person.y)*width+Math.floor(person.x)
                const r = row[tile]
                if (r>=0 && pressure[tile]>70 && air[4*r]>12) {
                    const breath = .35*stepSize
                    flow[3*r] -= breath
                    flow[3*r+2] += breath
                }
            }
            model.step(stepSize)
            for (const tile of tiles) {
                const k = row[tile]*4
                pressure[tile] = air[k]+air[k+1]+air[k+2]
            }
        },
        dispose: model.dispose,
    }
}
