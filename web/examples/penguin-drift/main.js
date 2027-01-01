import { App, Query, Render, Res, plugin, system } from "../../dist/index.js"
import { ThreeRenderPlugin, getThree, getThreeSystems } from "../../dist/three.js"
import { DriftPlugin, Run, Input, Friend, Gate, FINISH, LIMIT, clamp } from "./game.js"
import { intro } from "./intro.js"
import { lights, mountain } from "./scenery.js"
import { piste } from "./piste.js"

const $ = (selector) => document.querySelector(selector)
const canvas = $("canvas")
const keys = new Set()
let state = "menu",
    time = 0,
    last = 0,
    pending = false,
    reset = false,
    jump = false,
    pointer = null
let currentX = 0,
    target = 0,
    pointerX = 0,
    pointerId = null,
    lastCount = 1,
    broken = 0,
    jumps = 0,
    best = 0
let muted = false,
    audio
try {
    best = Number(localStorage.getItem("drift.best")) || 0
    muted = localStorage.getItem("drift.mute") === "1"
} catch {}
function soundIcon() {
    document.body.toggleAttribute("data-muted", muted)
    $("#audio").setAttribute("aria-label", muted ? "Включить звук" : "Выключить звук")
}
function unlock() {
    if (muted || !window.AudioContext) return
    audio ??= new AudioContext()
    if (audio.state === "suspended") audio.resume()
}
// Short synthesized game effects. No audio files or network requests.
function chirp(from, to, duration, volume = 0.075, wave = "sine") {
    if (!audio || muted) return
    const osc = audio.createOscillator(),
        gain = audio.createGain(),
        now = audio.currentTime
    osc.type = wave
    osc.frequency.setValueAtTime(from, now)
    osc.frequency.exponentialRampToValueAtTime(to, now + duration)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.017)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    osc.connect(gain).connect(audio.destination)
    osc.start(now)
    osc.stop(now + duration)
}

function change(next) {
    state = next
    document.body.dataset.state = next
    last = 0
    jump = false
    pointer = null
    pointerId = null
    keys.clear()
    $("#best b").textContent = best
    const paused = next === "pause",
        help = next === "help",
        result = next === "end"
    $("#overlay").hidden = !(paused || help || result)
    $("#info").hidden = !help
    $("#results").hidden = !result
    $("#again").hidden = !paused
    $("#home").hidden = help
    $("#heading").textContent = paused ? "Пауза" : help ? "Как играть" : "В океане!"
    $("#resume span").textContent = paused ? "Продолжить" : help ? "Понятно" : "Ещё раз"
    $("#bonus").style.animation = "none"
    if (!$("#overlay").hidden) $("#resume").focus({ preventScroll: true })
}
function play(restart = false) {
    unlock()
    if (restart || state !== "pause") {
        reset = true
        lastCount = 1
        jumps = broken = currentX = 0
        chirp(380, 920, 0.22)
    }
    change("play")
}
function pause() {
    if (state === "play") change("pause")
    else if (state === "pause") play()
}
function finish(run) {
    const record = run.flock > best
    best = Math.max(best, run.flock)
    try {
        localStorage.setItem("drift.best", best)
    } catch {}
    $("#results b").textContent = run.flock
    $("#results p").textContent = (record ? "Новый рекорд!" : "Рекорд " + best) + " · Собрано " + run.recruited
    chirp(340, 1320, 0.5)
    change("end")
}
function pop(message, style = "") {
    const label = $("#bonus")
    label.textContent = message
    label.className = style
    label.style.animation = "none"
    void label.offsetWidth
    label.style.animation = "rise .95s both"
}
function hud(run) {
    currentX = run.x
    $("#progress div").style.width = Math.min(100, (100 * run.distance) / FINISH) + "%"
    $("#count b").textContent = run.flock
    $("#leap").disabled = run.cooldown > 0 || run.stun > 0 || run.distance >= FINISH
    const diff = run.flock - lastCount
    if (diff > 0) {
        pop("+" + diff)
        chirp(620, 1300, 0.25)
    } else if (diff < 0) {
        pop("−" + Math.abs(diff), "bad")
        chirp(163, 36, 0.4, 0.12, "triangle")
    } else if (run.broken !== broken) {
        pop("Бум!", "jump")
        chirp(210, 47, 0.34, 0.12, "triangle")
    } else if (run.jumps !== jumps) chirp(204, 740, 0.35)
    lastCount = run.flock
    broken = run.broken
    jumps = run.jumps
    if (run.distance >= FINISH + 45) finish(run)
}

const ViewPlugin = plugin((app) => {
    const { scene, camera, renderer } = getThree(app)
    lights(scene)
    const cover = intro(scene),
        ground = mountain(scene),
        track = piste(scene)
    const draw = system(
        { run: Res(Run), input: Res(Input), birds: Query(Friend), gates: Query(Gate) },
        ({ run, input, birds, gates }) => {
            const menu = state === "menu" || state === "help"
            cover.group.visible = menu
            track.group.visible = !menu
            if (menu) cover.update(camera, time, camera.aspect)
            else {
                track.update(camera, run, birds, gates, input.dt)
                if (state === "play") hud(run)
            }
            ground(menu, menu ? 0 : run.distance, camera)
        },
    )
    app.addSystem(Render, draw.after(getThreeSystems(app).resize))
    app.onClose(() => {
        renderer.setAnimationLoop(null)
        const assets = new Set([scene.background])
        scene.traverse((o) => {
            if (o.geometry) assets.add(o.geometry)
            if (o.material) assets.add(o.material)
            if (o.material?.map) assets.add(o.material.map)
            if (o.isInstancedMesh) assets.add(o)
        })
        for (const a of assets) a.dispose()
        audio?.close()
    })
})

function controls() {
    soundIcon()
    $("#audio").onclick = () => {
        muted = !muted
        soundIcon()
        unlock()
        chirp(400, 740, 0.16)
        try {
            localStorage.setItem("drift.mute", muted ? "1" : "0")
        } catch {}
    }
    $("#help").onclick = () => change("help")
    $("#start").onclick = () => play()
    $("#resume").onclick = () => (state === "help" ? change("menu") : play())
    $("#again").onclick = () => play(true)
    $("#home").onclick = () => change("menu")
    $("#pause").onclick = pause
    $("#leap").onpointerdown = (e) => {
        e.preventDefault()
        jump = true
    }
    $("#leap").onclick = (e) => {
        if (e.detail === 0) jump = true
    }
    addEventListener("keydown", (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return
        if (
            [
                "Space",
                "Enter",
                "Escape",
                "KeyP",
                "KeyA",
                "ArrowLeft",
                "KeyD",
                "ArrowRight",
                "ArrowUp",
                "KeyW",
            ].includes(e.code)
        ) {
            if (e.code === "Enter" && document.activeElement?.tagName === "BUTTON") return
            e.preventDefault()
            if (e.repeat) return
            keys.add(e.code)
            if (e.code === "Escape" || e.code === "KeyP") {
                if (state === "help" || state === "end") change("menu")
                else pause()
            } else if (["Space", "Enter", "ArrowUp", "KeyW"].includes(e.code)) {
                if (state === "play") jump = true
                else if (state === "help") change("menu")
                else play()
            }
        }
    })
    addEventListener("keyup", (e) => keys.delete(e.code))
    canvas.onpointerdown = (e) => {
        if (state !== "play" || pointerId !== null) return
        pointerId = e.pointerId
        canvas.setPointerCapture(e.pointerId)
        pointerX = e.clientX
        pointer = currentX
        target = currentX
        if (e.pointerType === "mouse") target = clamp((e.clientX / canvas.clientWidth - 0.5) * 23, -LIMIT, LIMIT)
    }
    canvas.onpointermove = (e) => {
        if (pointerId !== e.pointerId) return
        const delta =
            e.pointerType === "mouse"
                ? (e.clientX / canvas.clientWidth - 0.5) * 23
                : pointer + ((e.clientX - pointerX) * 23) / Math.min(canvas.clientWidth, 720)
        target = clamp(delta, -LIMIT, LIMIT)
    }
    canvas.onlostpointercapture = (e) => {
        if (e.pointerId === pointerId) {
            pointer = null
            pointerId = null
        }
    }
    addEventListener("blur", () => {
        if (state === "play") pause()
    })
    document.addEventListener("visibilitychange", () => {
        if (document.hidden && state === "play") pause()
    })
    $("#start span").textContent = "Играть"
    $("#start").disabled = false
}
async function start() {
    await document.fonts.load("900 24px Nunito")
    const app = await App.new()
    app.add(DriftPlugin)
    app.add(ThreeRenderPlugin({ canvas, pixelRatio: () => Math.min(devicePixelRatio, 1.6) }))
    app.add(ViewPlugin)
    const { renderer } = getThree(app)
    let dirty = true
    addEventListener("resize", () => {
        dirty = true
    })
    async function frame(now) {
        if (pending) return
        if (!dirty && state !== "play" && state !== "menu") return
        if (!dirty && state === "menu" && now - last < 1000 / 32) return
        pending = true
        dirty = false
        try {
            const dt = last ? clamp((now - last) / 1000, 0, 0.1) : 0
            last = now
            time += dt
            const axis =
                Number(keys.has("ArrowRight") || keys.has("KeyD")) - Number(keys.has("ArrowLeft") || keys.has("KeyA"))
            app.world.insertResource(
                Input({ dt: state === "play" ? dt : 0, reset, jump, drag: pointer !== null, target, axis }),
            )
            reset = jump = false
            await app.update()
        } finally {
            pending = false
        }
    }
    change("menu")
    await frame(performance.now())
    controls()
    addEventListener("pagehide", (e) => {
        if (!e.persisted) app.close()
    })
    renderer.setAnimationLoop((now) =>
        frame(now).catch((e) => {
            renderer.setAnimationLoop(null)
            report(e)
        }),
    )
}
function report(e) {
    $("#error").hidden = false
    $("#error").textContent = "Для игры нужен браузер с WebGL 2. " + e.message
    console.error(e)
}
start().catch(report)
