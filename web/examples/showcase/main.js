import { benchmark, flight, fastFlight, simdFlight } from "./bench.js"

const scenes = {
    birds: [() => import("./birds.js"), "Move the pointer to steer the flock. Edit its flight system live."],
    voxel: [() => import("./voxel.js"), "WASD to move, Space to jump. Drag to look, tap to use a tool. Select slots with 1–5."],
    city: [() => import("./city.js"), "Drag to pan, scroll to zoom. Try Green wave, then launch a meteor."],
    colony: [() => import("./colony.js"), "Trigger a breach, isolate the leak, then open Mods. Click doors to toggle them."],
}

const el = selector => document.querySelector(selector)
const loading = el("#loading")
const editor = el("#editor")
const area = el("textarea")
const results = el("#results")
const status = el("#status")
const edit = el("#edit")
const bench = el("#bench")
const stage = el("#stage")
let name, active, ticket = 0

function showEditor(open) {
    editor.hidden = !open
    edit.setAttribute("aria-expanded", String(open))
    edit.textContent = open ? "Close editor" : "‹/› Edit Blood"
    if (open) {
        area.focus({ preventScroll: true })
        editor.scrollIntoView({ behavior: "smooth", block: "nearest" })
    }
}

async function play(key) {
    const id = ++ticket
    name = key
    active?.dispose()
    active = undefined
    for (const b of document.querySelectorAll("[data-scene]")) {
        b.setAttribute("aria-current", String(b.dataset.scene === key))
    }
    loading.hidden = false
    loading.textContent = "Loading Blood…"
    edit.hidden = bench.hidden = key !== "birds"
    edit.disabled = true
    showEditor(false)
    results.hidden = true
    el("#hint").textContent = scenes[key][1]
    const canvas = el("canvas").cloneNode(false)
    el("canvas").replaceWith(canvas)
    try {
        const mod = await scenes[key][0]()
        if (id !== ticket) return
        const demo = await mod.createScene(canvas)
        if (id !== ticket) return demo.dispose()
        active = demo
        area.value = flight
        status.className = ""
        status.textContent = "Try 20× flight, then compile to accelerate the flock."
        edit.disabled = false
        const start = performance.now()
        async function draw() {
            if (id !== ticket) return
            try {
                await demo.render((performance.now() - start) / 1000)
                if (id !== ticket) return
                loading.hidden = true
                requestAnimationFrame(draw)
            } catch (error) {
                if (id !== ticket) return
                loading.hidden = false
                loading.textContent = error.message
            }
        }
        draw()
    } catch (error) {
        if (id === ticket) loading.textContent = error.message
    }
}
function route() {
    const key = location.hash.slice(1)
    play(Object.hasOwn(scenes,key) ? key : "birds")
}
for (const button of document.querySelectorAll("[data-scene]")) {
    button.onclick = () => { location.hash = button.dataset.scene }
}
window.addEventListener("hashchange", route)
el("#restart").onclick = () => play(name)
el("#fullscreen").hidden = !document.fullscreenEnabled
el("#fullscreen").onclick = () => stage.requestFullscreen()
edit.onclick = () => showEditor(editor.hidden)
el("#reset").onclick = () => {
    area.value = flight
    status.className = ""
    status.textContent = "Compile to restore the original system."
}
el("#speed").onclick = () => {
    area.value = fastFlight
    status.className = ""
    status.textContent = "Compile to multiply horizontal speed by 20."
    const at = fastFlight.indexOf("20.0")
    area.focus({ preventScroll: true })
    area.setSelectionRange(at, at+4)
}
el("#simd").onclick = () => {
    area.value = simdFlight
    status.className = ""
    status.textContent = "Compile to update all three axes with SIMD128."
}
el("#compile").onclick = () => {
    try {
        const start = performance.now()
        active.replace(area.value)
        status.className = ""
        status.textContent = "Compiled locally in " + (performance.now() - start).toFixed(1) + " ms · 100,000 birds preserved"
    } catch (error) {
        status.className = "error"
        status.textContent = error.message + " · Previous system still running"
        if (Number.isInteger(error.offset)) {
            area.focus()
            area.setSelectionRange(error.offset, error.offset + 1)
        }
    }
}
bench.onclick = async () => {
    const id = ticket
    results.hidden = false
    bench.disabled = true
    results.textContent = "Comparing four implementations on separate flocks…"
    await new Promise(resolve => setTimeout(resolve, 40))
    try {
        if (id !== ticket) return
        const { js, blood, bevy, bitecs } = await benchmark()
        if (id === ticket) results.textContent = "100,000 birds · JS Float32Array " + js.toFixed(3)
            + " ms · Blood WASM " + blood.toFixed(3) + " ms · bitECS " + bitecs.toFixed(3) + " ms · Bevy ECS WASM " + bevy.toFixed(3)
            + " ms · Median per step over 20 batches, rendering excluded. All coordinates match. The same renderer produced four identical final frames."
    } catch (error) {
        if (id === ticket) results.textContent = error.message
    } finally {
        bench.disabled = false
    }
}
route()
