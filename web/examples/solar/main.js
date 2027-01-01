import { App, Commands, Entity, PostStartup, Query, Render, Res, plugin, system } from "../../dist/index.js"
import { THREE, ThreeRenderPlugin, ThreeSync, getThree, getThreeSystems } from "../../dist/three.js"
import { Controls, FlightPlugin, Model, Race, Ship } from "./game.js"
import { barrier, ring, ship, sparks } from "./models.js"
import { landscape } from "./landscape.js"

const $ = (selector) => document.querySelector(selector)
const canvas = $("canvas"),
    launch = $("#start"),
    pause = $("#pause")
const input = { dt: 0, narrow: 0, axis: 0, aim: null, reset: false }
let effect
let state = "ready",
    score = 0,
    record = 0,
    last = 0,
    elapsed = 0,
    pending = false
try {
    record = Number(localStorage.getItem("solar.best")) || 0
} catch {}
const pressed = new Set()

function change(next) {
    state = next
    pressed.clear()
    input.aim = null
    last = 0
    const paused = state === "paused",
        ended = state === "ended"
    $(".launch").hidden = state === "playing"
    pause.disabled = state !== "playing"
    $("#label").textContent = paused ? "ПРОДОЛЖИТЬ" : ended ? "ЗАНОВО" : "СТАРТ"
    $("#dialog").hidden = !paused && !ended
    $("#help").hidden = state !== "ready"
    if (paused || ended) {
        $("#message").textContent = paused ? "ПАУЗА" : "ФИНИШ"
        $("#result").textContent = "ОЧКИ " + score + "   /   РЕКОРД " + Math.max(record, score)
    }
}
function toggle() {
    if (state === "playing") return change("paused")
    if (state === "ended") input.reset = true
    change("playing")
}
function event(name, points) {
    effect = name
    const node = name === "ring" ? $("#bonus") : $("#flash")
    node.textContent = points ? "+" + points : ""
    node.className = ""
    void node.offsetWidth
    node.className = points ? "show" : "hit"
}
const ViewPlugin = plugin(app => {
    app.addSystem(PostStartup, system(Commands, Query(Entity, Ship), (commands, ships) => {
        for (const [entity] of ships) commands.insert(entity, ThreeSync({ rotation: false }))
    }))
    let previousPoints = 0, previousShields = 3
    const three = getThree(app)
    const { scene, renderer } = three
    renderer.outputColorSpace = THREE.SRGBColorSpace
    const scroll = landscape(scene)
    const burst = sparks(scene)
    three.createObject = (_, id) => (id === Model.ship ? ship() : id === Model.ring ? ring() : barrier())
    const { transforms, resize } = getThreeSystems(app)
    const speed = $("#speed"),
        meter = $(".meter div"),
        rings = $("#rings"),
        display = $("#points")
    const cells = [...document.querySelectorAll(".shields i")]
    app.addSystem(
        Render,
        system({ pilot: Query(Entity, Ship), race: Res(Race) }, ({ pilot, race }) => {
            const [[entity, player]] = pilot
            if (race.points > previousPoints) event("ring", race.points - previousPoints)
            if (player.shields < previousShields) event("hit")
            previousPoints = race.points
            previousShields = player.shields
            scroll(race.distance, canvas.clientWidth / canvas.clientHeight)
            const model = three.getObject(entity)
            if (model) {
                burst(effect, model.position.x, input.dt)
                effect = undefined
                model.rotation.z = -player.vx * 0.028
                model.rotation.y = -player.vx * 0.014
                model.position.y += Math.sin(elapsed * 3.4) * 0.042
                model.visible = player.grace === 0 || Math.sin(elapsed * 29) > -0.3
                for (const child of model.children) {
                    if (child.name === "jet") child.scale.y = 0.74 + 0.25 * Math.sin(elapsed * 48)
                }
            }
            score = race.points + Math.floor(race.distance)
            display.textContent = String(score).padStart(6, "0")
            speed.textContent = String(input.dt ? Math.round(race.speed * 3.6) : 0).padStart(3, "0")
            meter.style.width = (input.dt ? (race.speed / 64) * 100 : 0) + "%"
            rings.textContent = String(race.rings).padStart(2, "0")
            cells.forEach((cell, i) => cell.classList.toggle("lost", i >= player.shields))
            if (!player.shields && state !== "ended") {
                record = Math.max(score, record)
                try {
                    localStorage.setItem("solar.best", record)
                } catch {}
                change("ended")
            }
        })
            .after(transforms)
            .after(resize),
    )
    app.onClose(() => {
        const assets = new Set()
        scene.traverse((object) => {
            if (object.geometry) assets.add(object.geometry)
            if (object.material) {
                if (object.material.map) assets.add(object.material.map)
                assets.add(object.material)
            }
        })
        for (const asset of assets) asset.dispose()
    })
})

async function start() {
    const app = await App.new()
    app.add(FlightPlugin)
    app.add(ThreeRenderPlugin({ canvas, pixelRatio: () => Math.min(devicePixelRatio, 1.5) }))
    app.add(ViewPlugin)
    const { renderer } = getThree(app)
    getThree(app).onDispose(() => renderer.setAnimationLoop(null))
    async function frame(now) {
        if (pending) return
        pending = true
        try {
            const dt = last ? Math.min(0.075, Math.max(0, (now - last) / 1000)) : 0
            last = now
            input.dt = state === "playing" ? dt : 0
            if (state === "playing" || state === "ready") elapsed += dt
            input.axis =
                Number(pressed.has("ArrowRight") || pressed.has("KeyD")) -
                Number(pressed.has("ArrowLeft") || pressed.has("KeyA"))
            input.narrow = Math.max(0, Math.min(1, 1.35 - canvas.clientWidth / canvas.clientHeight))
            app.world.insertResource(Controls({ ...input, pointer: input.aim != null, aim: input.aim ?? 0 }))
            await app.update()
            input.reset = false
        } finally {
            pending = false
        }
    }
    await frame(performance.now())
    change("ready")
    launch.disabled = false
    launch.onclick = pause.onclick = toggle
    addEventListener("keydown", (event) => {
        if (["Space", "Enter", "Escape", "KeyP", "ArrowRight", "ArrowLeft", "KeyA", "KeyD"].includes(event.code))
            event.preventDefault()
        if (event.repeat) return
        if (
            event.code === "Space" ||
            event.code === "Enter" ||
            (["KeyP", "Escape"].includes(event.code) && ["playing", "paused"].includes(state))
        )
            toggle()
        pressed.add(event.code)
    })
    addEventListener("keyup", (event) => pressed.delete(event.code))
    function point(event) {
        input.aim = Math.max(-4.5, Math.min(4.5, (event.clientX / canvas.clientWidth - 0.5) * 12))
    }
    canvas.onpointerdown = (event) => {
        if (state !== "playing") return
        canvas.setPointerCapture(event.pointerId)
        point(event)
    }
    canvas.onpointermove = (event) => {
        if (canvas.hasPointerCapture(event.pointerId)) point(event)
    }
    canvas.onlostpointercapture = () => {
        input.aim = null
    }
    addEventListener("blur", () => {
        if (state === "playing") change("paused")
    })
    addEventListener("pagehide", (event) => {
        if (!event.persisted) {
            renderer.setAnimationLoop(null)
            app.close()
        }
    })
    renderer.setAnimationLoop((now) =>
        frame(now).catch((error) => {
            renderer.setAnimationLoop(null)
            report(error)
        }),
    )
}
function report(error) {
    $("#error").hidden = false
    $("#error").textContent = "Не удалось запустить игру. Нужен браузер с WebGL 2. " + error.message
    console.error(error)
}
start().catch(report)
