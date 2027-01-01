import { App, Mut, PostUpdate, Query, Update, component, f64, system, u32 } from "../dist/index.js"

const Orbit = component({ angle: f64, speed: f64, radius: f64 })
const Position = component({ x: f64, y: f64 })
const Color = component({ index: u32 })
const app = await App.new()

const canvas = document.querySelector("canvas")
const ctx = canvas.getContext("2d")
const pause = document.querySelector("#pause")
const count = document.querySelector("output")
const palette = ["#ff9078", "#86ece3", "#f7d391", "#a9b5ff"]
const rings = [80, 146, 216, 296]
const tilt = 0.67
ctx.setTransform(2, 0, 0, 2, 800, 480)

function add(world, index, angle) {
    const radius = rings[index]
    world.spawn(
        Orbit({ angle, speed: 750 / radius ** 1.5, radius }),
        Position({ x: 0, y: 0 }),
        Color({ index }),
    )
}

let dt = 0
const step = system(Query(Mut(Orbit), Mut(Position)), satellites => {
    for (const [orbit, p] of satellites) {
        orbit.angle += orbit.speed * dt
        p.x = Math.cos(orbit.angle) * orbit.radius
        p.y = Math.sin(orbit.angle) * orbit.radius * tilt
    }
})

function light(x, y, radius, color) {
    ctx.fillStyle = ctx.shadowColor = color
    ctx.shadowBlur = radius * 4
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, 2 * Math.PI)
    ctx.fill()
    ctx.shadowBlur = 0
}
const draw = system(Query(Position, Color), satellites => {
    ctx.clearRect(-400, -240, 800, 480)
    for (const [i, radius] of rings.entries()) {
        ctx.strokeStyle = palette[i] + "50"
        ctx.beginPath()
        ctx.ellipse(0, 0, radius, radius * tilt, 0, 0, 2 * Math.PI)
        ctx.stroke()
    }
    light(0, 0, 23, "#ff705e")
    light(0, 0, 13, "#fff1c8")
    let total = 0
    for (const [p, color] of satellites) {
        light(p.x, p.y, 4, palette[color.index])
        total++
    }
    count.value = "Спутники · " + total
})

const Orbits = {
    build(app) {
        for (const index of rings.keys()) {
            const n = 6 + 4 * index
            for (let i = 0; i < n; i++) add(app.world, index, i * Math.PI * 2 / n + index)
        }
        app.addSystem(Update, step)
        app.addSystem(PostUpdate, draw)
    },
}
app.add(Orbits)

let playing = !matchMedia("(prefers-reduced-motion: reduce)").matches
let last = performance.now()
async function frame(now) {
    dt = Math.min((now - last) / 1000, 0.05)
    last = now
    if (playing) await app.update()
    requestAnimationFrame(frame)
}
function updateButton() { pause.textContent = playing ? "Пауза" : "Запустить" }
pause.disabled = false
pause.onclick = () => { playing = !playing; updateButton() }
canvas.onclick = async event => {
    const rect = canvas.getBoundingClientRect()
    const x = (event.clientX - rect.left) * 800 / rect.width - 400
    const y = ((event.clientY - rect.top) * 480 / rect.height - 240) / tilt
    const d = Math.hypot(x, y)
    const ring = rings.reduce((best, r, i) => Math.abs(r - d) < Math.abs(rings[best] - d) ? i : best, 0)
    add(app.world, ring, Math.atan2(y, x))
    dt = 0
    await app.update()
}
window.addEventListener("pagehide", event => { if (!event.persisted) app.close() })
updateButton()
await app.run()
requestAnimationFrame(frame)
