import { createWorld, Transform, ChildOf, GlobalTransform, propagateTransforms } from "hemoglobin-engine"
import { seed } from "./bench.js"
import { renderer } from "./voxel-gl.js"
import {
    Mesh,
    landscape,
    terrain,
    ore,
    steel,
    ice,
    gold,
    hide,
    glove,
    white,
    dark,
    jacket,
    copper,
    slate,
    turf,
    soil,
    log,
    water,
    pine,
    cherry,
    sand,
    snow,
    needles,
    birch,
    rind,
    transparent,
} from "./voxel-land.js"

const clamp = (n, a, b) => Math.min(b, Math.max(a, n))
const ease = (t) => {
    const n = clamp(t, 0, 1)
    return n * n * (3 - 2 * n)
}
const materials = new Map([
    [ore, "Sea quartz"],
    [log, "Timber"],
    [pine, "Foliage"],
    [cherry, "Blossoms"],
    [birch, "Birch"],
    [needles, "Needles"],
    [sand, "Sand"],
    [snow, "Snow"],
])
const slots = [
    { id: 0, label: "Quarry pick" },
    { id: copper, label: "Copper" },
    { id: slate, label: "Slate" },
    { id: turf, label: "Turf" },
    { id: ore, label: materials.get(ore) },
]

// Only the wrist is animated. Fingers, shaft, bindings, blade segments
// and the selected building material inherit it through ChildOf.
function makeHand(world) {
    const root = world.spawn(Transform())
    const parts = []
    function box(id, x, y, z, w, h, d, when = "always", parent = root) {
        const entity = world.spawn(Transform({ x, y, z }), ChildOf(parent))
        parts.push({ entity, id, w, h, d, when })
        return entity
    }
    box(jacket, 9, -654, 109, 111, 1208, 166)
    box(dark, 10, -63, 66, 117, 37, 112)
    box(gold, 10, -50, 58, 111, 9, 109)
    box(glove, 0, -7, 12, 93, 65, 80)
    for (let i = 0; i < 3; i++) box(hide, -20, 18 - i * 19, -29, 55, 16, 21)
    box(glove, 20, 14, -28, 36, 33, 25)
    const grip = box(hide, 0, 64, 0, 31, 294, 32, "pick")
    box(steel, 0, -141, 0, 42, 28, 42, "pick", grip)
    box(gold, 0, -121, 0, 37, 10, 38, "pick", grip)
    for (let y = 39; y < 93; y += 20) box(glove, 0, y, 0, 37, 10, 37, "pick", grip)
    box(steel, 0, 113, 0, 46, 48, 42, "pick", grip)
    box(gold, 0, 158, 0, 47, 62, 48, "pick", grip)
    box(dark, 0, 158, -25, 25, 25, 6, "pick", grip)
    box(ice, 0, 158, -30, 16, 15, 6, "pick", grip)
    for (const side of [-1, 1]) {
        for (const [dx, dy, w, h] of [
            [43, 160, 46, 43],
            [75, 148, 24, 43],
            [97, 132, 22, 36],
            [117, 112, 20, 34],
            [133, 94, 12, 30],
        ]) {
            box(steel, side * dx, dy, 0, w + 3, h + 4, 36, "pick", grip)
            box(ice, side * dx, dy + 8, -3, w, h - 15, 40, "pick", grip)
            box(white, side * dx, dy + h * 0.5, -2, w, 6, 38, "pick", grip)
        }
    }
    box(0, 0, 115, 2, 175, 175, 175, "block")
    return (mesh, clock, swing, bob, held) => {
        const active = held !== 0
        const x = active ? 408 : 465
        world.insert(
            root,
            Transform({
                x: x + Math.sin(clock * 1.7) * 7 - (active ? 122 : 175) * swing,
                y: -245 + 3 * Math.cos(clock * 1.3) + bob + (active ? 61 : 143) * swing,
                z: 760 + 31 * swing,
                rz: active ? 0.14 + 0.42 * swing : 0.57 + 0.84 * swing,
                ry: active ? -0.65 : -0.29,
                rx: active ? 0.28 : 0.13 - 0.23 * swing,
            }),
        )
        world.runSystem(propagateTransforms)
        mesh.reset()
        for (const part of parts) {
            if ((active && part.when === "pick") || (!active && part.when === "block")) continue
            const g = world.get(part.entity, GlobalTransform)
            mesh.box(g.x, g.y, g.z, part.w, part.h, part.d, part.id || held, 0, g, 1.09)
        }
    }
}

// Exact grid traversal from the first-person crosshair. The previous cell
// is always the face-adjacent location where a new block can be placed.
function pick(world, cam) {
    const dir = [Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch)]
    const eye = [cam.x, cam.y, cam.z]
    const pos = eye.map(Math.floor)
    const step = dir.map(Math.sign)
    const span = dir.map((v) => (v === 0 ? Infinity : Math.abs(1 / v)))
    const edge = span.map((d, k) => (d === Infinity ? d : d * (step[k] === 1 ? pos[k] + 1 - eye[k] : eye[k] - pos[k])))
    for (let i = 0; i < 30; i++) {
        const k = edge.indexOf(Math.min(...edge))
        if (edge[k] > 6.7) return null
        const previous = pos.slice()
        pos[k] += step[k]
        edge[k] += span[k]
        if (world.solid(...pos)) return { pos, previous, id: world.get(...pos) }
    }
    return null
}

function capturePose(t, cam) {
    const walk = ease(t / 1.5),
        close = ease((t - 0.24) / 1.48)
    const leave = ease((t - 3.86) / 1.82)
    cam.x = -2.05 + 1 * walk + 0.38 * leave
    cam.z = -3.05 + 1.83 * walk + 0.38 * leave
    cam.y = 7.66 + 0.039 * Math.sin(t * 14) * (1 - walk)
    const dx = 0.5 - cam.x,
        dz = 2.5 - cam.z
    const target = Math.atan2(dx, dz)
    const height = 6.53 - 0.53 * ease((t - 2.21) / 0.49) + 0.53 * ease((t - 3.44) / 0.41)
    const vertical = Math.atan2(height - cam.y, Math.hypot(dx, dz))
    cam.yaw =
        (0.08 + 0.085 * t) * (1 - close) + target * close - 0.47 * leave + 0.12 * Math.sin(Math.max(0, t - 6) * 0.35)
    cam.pitch = 0.122 * (1 - close) + vertical * close + 0.454 * leave
}

export async function createScene(canvas, { capture = false } = {}) {
    const c = canvas.getContext("2d")
    const scene = renderer()
    const blocks = landscape()
    const world = await createWorld()
    const hand = makeHand(world)
    const pieces = new Mesh(),
        rig = new Mesh()
    const random = seed(810)
    const camera = { x: -1.05, y: 7.66, z: -1.22, yaw: 0.395, pitch: -0.268 }
    const counts = new Map([
        [copper, 4],
        [slate, 8],
        [turf, 6],
        [ore, 2],
    ])
    const dust = []
    const keys = new Set()
    const actions = slots.map((v) => ({ ...v }))
    const mobile = !capture && navigator.maxTouchPoints > 0
    let movePad = null,
        look = null,
        jump = false
    let time = 0,
        last = 0,
        slot = 0,
        sweep = -10,
        nextAction = 0
    let vertical = 0,
        ground = true,
        bob = 0,
        message = "",
        notice = -10,
        dirty = true
    const input = new AbortController()
    function select(n) {
        // The last slot holds the most recently mined special material.
        // Select it again to recover any other collected material.
        if (n === 4 && slot === 4) {
            const bag = Array.from(counts.keys()).filter((id) => materials.has(id) && counts.get(id) > 0)
            if (bag.length) {
                const id = bag[(bag.indexOf(actions[4].id) + 1) % bag.length]
                actions[4] = { id, label: materials.get(id) }
            }
        }
        slot = n
    }
    function occupied(x, y, z) {
        return (
            x < camera.x + 0.29 &&
            x + 1 > camera.x - 0.29 &&
            z < camera.z + 0.29 &&
            z + 1 > camera.z - 0.29 &&
            y < camera.y + 0.16 &&
            y + 1 > camera.y - 1.66 + 0.0001
        )
    }
    function strike(t) {
        const hit = pick(blocks, camera)
        sweep = t
        if (!hit) return
        const build = slot !== 0
        const [x, y, z] = build ? hit.previous : hit.pos
        if (y < 1 || !blocks.inside(x, y, z)) return
        const id = build ? actions[slot].id : hit.id
        if (build) {
            if (occupied(x, y, z) || !counts.get(id)) return
            blocks.put(x, y, z, id)
            counts.set(id, counts.get(id) - 1)
        } else {
            blocks.put(x, y, z, 0)
            if (transparent(blocks.get(x, y + 1, z))) blocks.put(x, y + 1, z, 0)
            const item = id === soil ? turf : id
            if (materials.has(item)) actions[4] = { id: item, label: materials.get(item) }
            counts.set(item, (counts.get(item) ?? 0) + 1)
            message = "+1 " + actions.find((v) => v.id === item).label
            notice = t
        }
        dirty = true
        for (let i = 0; i < (build ? 16 : 39); i++) {
            dust.push({
                x: x + random(),
                y: y + 0.25 + random() * 0.75,
                z: z + random(),
                at: t,
                dx: (random() - 0.5) * 3.6,
                dy: 1.3 + random() * 2.55,
                dz: (random() - 0.5) * 3.6,
                size: 0.045 + random() * 0.09,
                id: id === ore && i % 3 === 0 ? ice : id,
            })
        }
    }
    const steps = [
        [
            1.79,
            () => {
                sweep = 1.79
            },
        ],
        [
            2.04,
            () => {
                strike(2.04)
                sweep = 1.79
            },
        ],
        [2.68, () => select(1)],
        [
            3.17,
            () => {
                sweep = 3.17
            },
        ],
        [
            3.39,
            () => {
                strike(3.39)
                sweep = 3.17
            },
        ],
        [4.14, () => select(0)],
    ]
    function stepPlayer(dt) {
        let f = Number(keys.has("KeyW")) - Number(keys.has("KeyS")) + (movePad?.dy || 0)
        let r = Number(keys.has("KeyD")) - Number(keys.has("KeyA")) + (movePad?.dx || 0)
        camera.yaw += (Number(keys.has("ArrowRight")) - Number(keys.has("ArrowLeft"))) * dt * 1.5
        camera.pitch = clamp(
            camera.pitch + (Number(keys.has("ArrowUp")) - Number(keys.has("ArrowDown"))) * dt,
            -1.48,
            1.48,
        )
        const speed = (dt * 4.3) / Math.max(1, Math.hypot(f, r))
        const a = Math.sin(camera.yaw),
            b = Math.cos(camera.yaw)
        const wet = blocks.get(Math.floor(camera.x), Math.floor(camera.y - 1.5), Math.floor(camera.z)) === water
        const blocked = (x, y, z) => {
            if (x < -42 || x > 42 || z < -30 || z > 54) return true
            for (const X of [Math.floor(x - 0.29), Math.floor(x + 0.29)])
                for (const Z of [Math.floor(z - 0.29), Math.floor(z + 0.29)]) {
                    for (let Y = Math.floor(y - 1.66 + 1e-5); Y <= Math.floor(y + 0.16); Y++)
                        if (Y < 1 || blocks.solid(X, Y, Z)) return true
                }
            return false
        }
        const x = camera.x + (a * f + b * r) * speed,
            z = camera.z + (b * f - a * r) * speed
        if (!blocked(x, camera.y, camera.z)) camera.x = x
        if (!blocked(camera.x, camera.y, z)) camera.z = z
        if ((keys.has("Space") || jump) && (ground || wet)) vertical = 7.6
        jump = false
        vertical += dt * (wet ? 13 - 5 * vertical : -19)
        vertical = clamp(vertical, -25, 8)
        const y = camera.y + vertical * dt
        ground = false
        if (!blocked(camera.x, y, camera.z)) camera.y = y
        else {
            if (vertical < 0) {
                ground = true
                camera.y = Math.floor(y - 1.66) + 1 + 1.66
            }
            vertical = 0
        }
        bob = f || r ? Math.sin(time * 13) * 8 : 0
    }
    function effects() {
        pieces.reset()
        const hit = pick(blocks, camera)
        if (hit) {
            const [x, y, z] = hit.pos
            for (let k = 0; k < 3; k++)
                for (const i of [-1, 1])
                    for (const j of [-1, 1]) {
                        const pos = [x + 0.5, y + 0.5, z + 0.5]
                        const size = [0.013, 0.013, 0.013]
                        size[k] = 1.015
                        pos[(k + 1) % 3] += i * 0.504
                        pos[(k + 2) % 3] += j * 0.504
                        pieces.box(...pos, ...size, white, 0, null, 1.6)
                    }
        }
        while (dust.length && time - dust[0].at > 0.6) dust.shift()
        for (const p of dust) {
            const age = time - p.at
            const side = p.size * (1 - age / 0.6)
            if (side <= 0) continue
            pieces.box(
                p.x + p.dx * age,
                p.y + p.dy * age - 8 * age * age,
                p.z + p.dz * age,
                side,
                side,
                side,
                p.id,
                age * 7,
            )
        }
    }
    function point(e) {
        const r = canvas.getBoundingClientRect()
        return [((e.clientX - r.left) * 1280) / r.width, ((e.clientY - r.top) * 720) / r.height]
    }
    function down(e) {
        const [x, y] = point(e)
        if (y >= 604 && y < 696 && x >= 428 && x < 848) {
            select(Math.floor((x - 428) / 84))
            return
        }
        if (e.button === 2) {
            const saved = slot
            if (!slot) slot = 1
            strike(time)
            slot = saved
            return
        }
        if (mobile && x > 1054 && y > 560) {
            jump = true
            return
        }
        canvas.setPointerCapture(e.pointerId)
        const state = { x, y, id: e.pointerId, dx: 0, dy: 0, drag: false }
        if (e.pointerType === "touch" && x < 360 && y > 355) movePad = state
        else look = state
    }
    function move(e) {
        const [x, y] = point(e)
        if (movePad?.id === e.pointerId) {
            movePad.dx = clamp((x - movePad.x) / 66, -1, 1)
            movePad.dy = clamp((movePad.y - y) / 66, -1, 1)
        }
        if (look?.id !== e.pointerId) return
        const dx = x - look.x,
            dy = y - look.y
        if (Math.abs(dx) + Math.abs(dy) < 3 && !look.drag) return
        look.drag = true
        look.x = x
        look.y = y
        camera.yaw += dx * 0.004
        camera.pitch = clamp(camera.pitch - dy * 0.004, -1.48, 1.48)
    }
    function up(e) {
        if (movePad?.id === e.pointerId) movePad = null
        if (look?.id === e.pointerId) {
            if (!look.drag && e.type === "pointerup") strike(time)
            look = null
        }
    }
    function keyboard(e) {
        if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return
        if (
            !["KeyW", "KeyA", "KeyS", "KeyD", "Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(
                e.code,
            ) &&
            !/^Digit[1-5]$/.test(e.code)
        )
            return
        e.preventDefault()
        if (e.type === "keydown") {
            keys.add(e.code)
            if (!e.repeat && e.code.startsWith("Digit")) select(Number(e.code.slice(-1)) - 1)
        } else keys.delete(e.code)
    }
    if (!capture) {
        const bind = (target, type, fn) => target.addEventListener(type, fn, { signal: input.signal })
        bind(canvas, "pointerdown", down)
        bind(canvas, "pointermove", move)
        bind(canvas, "pointerup", up)
        bind(canvas, "pointercancel", up)
        bind(canvas, "contextmenu", (e) => e.preventDefault())
        bind(canvas, "wheel", (e) => {
            e.preventDefault()
            select((slot + Math.sign(e.deltaY) + 5) % 5)
        })
        bind(window, "keydown", keyboard)
        bind(window, "keyup", keyboard)
        bind(window, "blur", () => keys.clear())
        canvas.style.touchAction = "none"
    }
    function hud() {
        c.save()
        c.imageSmoothingEnabled = false
        const rect = (x, y, w, h, col) => {
            c.fillStyle = col
            c.fillRect(x, y, w, h)
        }
        const label = (s, x, y, size, color = "#fff", align = "center") => {
            c.font = "bold " + size + "px Arial,sans-serif"
            c.textAlign = align
            c.fillStyle = color
            c.fillText(s, x, y)
        }
        function plate(x, y, w, h, fill, stroke) {
            rect(x - 2, y + 2, w + 4, h + 2, "#0f222b96")
            rect(x, y, w, h, stroke)
            rect(x + 3, y + 3, w - 6, h - 6, fill)
        }
        plate(29, 30, 248, 57, "#14253bec", "#e8f2d4bd")
        const stamp = ["  2222  ", " 211112 ", "21111112", "21211212", " 212212 ", "  2112  ", "   22   "]
        for (const [i, row] of stamp.entries())
            for (const [j, n] of [...row].entries()) {
                if (n !== " ") rect(43 + j * 4, 44 + i * 4, 4, 4, n === "1" ? "#30d9d2" : "#adffee")
            }
        label("CLOUD QUARRY", 87, 66, 20, "#fffde2", "left")
        for (const [col, w] of [
            ["#101c30cf", 6],
            ["#fffee7", 2],
        ]) {
            rect(628, 360 - w / 2, 24, w, col)
            rect(640 - w / 2, 348, w, 24, col)
        }
        const age = time - notice
        if (age < 1.25) {
            c.globalAlpha = 1 - ease((age - 0.83) / 0.42)
            plate(531, 501 - age * 18, 218, 46, "#16283ee8", "#86dccc")
            label(message, 640, 531 - age * 18, 21, "#c0fff1")
            c.globalAlpha = 1
        }
        rect(426, 608, 428, 85, "#101d32c7")
        for (const [i, action] of actions.entries()) {
            const x = 431 + i * 84
            const active = i === slot
            plate(x, 612, 78, 76, active ? "#526a69" : "#1b293bf4", active ? "#ffeb86" : "#718592")
            if (active) rect(x + 1, 609, 76, 5, "#fff2a3")
            if (i === 0) {
                c.save()
                c.translate(x + 38, 651)
                c.rotate(0.65)
                rect(-5, -11, 10, 39, "#633633")
                rect(-4, -13, 5, 39, "#db8c42")
                rect(-21, -16, 42, 12, "#283142")
                rect(-20, -17, 40, 7, "#60e8dd")
                rect(-5, -20, 10, 15, "#f7b540")
                for (const dx of [-23, 15]) {
                    rect(dx, -12, 8, 14, "#236982")
                    rect(dx, -12, 6, 9, "#8ef7e6")
                }
                c.restore()
            } else {
                for (const [tx, ty, a, b, d, e, lum] of [
                    [39, 11, 21, 10, -21, 10, 1.05],
                    [18, 21, 21, 10, 0, 23, 0.89],
                    [39, 31, 21, -10, 0, 23, 0.69],
                ]) {
                    c.save()
                    c.translate(x + tx, 615 + ty)
                    c.transform(a, b, d, e, 0, 0)
                    c.drawImage(
                        scene.sheet,
                        (action.id === turf && ty !== 11 ? rind : action.id) * 16,
                        0,
                        16,
                        16,
                        0,
                        0,
                        1,
                        1,
                    )
                    if (lum < 1) rect(0, 0, 1, 1, "rgba(2,13,34," + (1 - lum) + ")")
                    c.restore()
                }
                label(String(counts.get(action.id)), x + 68, 679, 18, "#fff", "right")
            }
            label(String(i + 1), x + 9, 631, 13, active ? "#fff1b0" : "#d4dee7", "left")
            if (i === 4 && counts.size > 4) label("+", x + 62, 630, 14, "#fff1af")
        }
        c.shadowColor = "#102439"
        c.shadowBlur = 4
        c.shadowOffsetY = 2
        label(actions[slot].label, 640, 595, 21)
        if (mobile) {
            const strafe = movePad || { x: 142, y: 575, dx: 0, dy: 0 }
            for (const [x, y, r] of [
                [strafe.x, strafe.y, 68],
                [strafe.x + strafe.dx * 40, strafe.y - strafe.dy * 40, 32],
                [1144, 617, 54],
            ]) {
                c.beginPath()
                c.arc(x, y, r, 0, Math.PI * 2)
                c.fillStyle = "#11263c7d"
                c.fill()
                c.strokeStyle = "#ebfffaa6"
                c.lineWidth = 3
                c.stroke()
            }
            label("Jump", 1144, 625, 22)
        }
        c.restore()
    }
    return {
        get stock() {
            return Array.from(counts.values()).reduce((s, n) => s + n, 0)
        },
        dispose() {
            input.abort()
            world.close()
            scene.dispose()
        },
        render(t) {
            let dt = Math.max(0, Math.min(t - last, 0.18))
            time = t
            if (capture) {
                while (nextAction < steps.length && steps[nextAction][0] <= t) {
                    const [at, action] = steps[nextAction++]
                    capturePose(at, camera)
                    action()
                }
                capturePose(t, camera)
            } else {
                while (dt > 1e-6) {
                    const n = Math.min(dt, 1 / 90)
                    stepPlayer(n)
                    dt -= n
                }
            }
            last = t
            if (dirty) {
                scene.scenery(terrain(blocks))
                dirty = false
            }
            const phase = clamp((time - sweep) / 0.51, 0, 1)
            effects()
            hand(rig, time, Math.sin(Math.PI * phase) ** 2, bob, actions[slot].id)
            c.save()
            c.setTransform(canvas.width / 1280, 0, 0, canvas.height / 720, 0, 0)
            scene.paint(c, camera, time, pieces, rig)
            hud()
            c.restore()
        },
    }
}
