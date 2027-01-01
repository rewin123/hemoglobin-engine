import { flight, flock, seed } from "./bench.js"

const tau = Math.PI * 2
const { sin, cos, abs, floor } = Math

// Paint the sky and cliffs once. The foreground and flock are projected every frame.
function landscape() {
    const canvas = document.createElement("canvas")
    canvas.width = 1280
    canvas.height = 720
    const c = canvas.getContext("2d")
    const rand = seed(831)
    function fill(color, x, y, w, h) {
        c.fillStyle = color
        c.fillRect(x, y, w, h)
    }
    function gradient(top, bottom, stops) {
        const g = c.createLinearGradient(0, top, 0, bottom)
        for (const [pos, color] of stops) g.addColorStop(pos, color)
        return g
    }
    function oval(x, y, rx, ry, color) {
        c.beginPath()
        c.ellipse(x, y, rx, ry, 0, 0, tau)
        c.fillStyle = color
        c.fill()
    }
    fill(gradient(0, 510, [[0, "#5a64a4"], [.27, "#ba8eb5"], [.55, "#ff9076"], [.8, "#ffc17b"], [1, "#fff0ac"]]), 0, 0, 1280, 510)
    const sun = c.createRadialGradient(878, 354, 45, 878, 354, 427)
    sun.addColorStop(0, "#ffed9f")
    sun.addColorStop(.27, "#ffb36697")
    sun.addColorStop(1, "#ff7c6b00")
    fill(sun, 0, 0, 1280, 510)
    oval(878, 354, 70, 70, "#fffee2")
    // Long banks of warm, high-altitude clouds.
    for (let i = 0; i < 54; i++) {
        const x = rand() * 1550 - 150, y = rand() * 410
        const width = rand() * 220 + 40
        const h = rand() ** 2 * 24 + 2
        for (let j = 0; j < 48; j++) {
            const a = rand()
            const dy = sin(a * Math.PI) * h * (rand() + .6)
            const b = x + width * a
            oval(b, y - dy + (b - x) * .065, rand() * 44 + 14, 1 + rand() * h * .5,
                j < 32 ? "#fff2b532" : "#ff958833")
        }
    }
    function ridge(base, color, phase, height, coast, trees) {
        const points = []
        let noise = 0
        c.beginPath()
        c.moveTo(0, coast)
        for (let x = 0; x < 1281; x++) {
            noise = noise * .95 + rand() * 2 - 1
            const shape = .55 + .3 * sin(x * .008 + phase) + .14 * cos(x * .018 - phase)
                + .047 * sin(.056 * x) + .023 * cos(.14 * x)
            const y = base - height * shape * (.13 + abs(x - 866) / 670) + noise
            points.push(y)
            c.lineTo(x, Math.min(y, coast))
        }
        c.lineTo(1280, coast)
        c.closePath()
        c.fillStyle = color
        c.fill()
        if (trees) {
            for (let x = 0; x < 1280; x += 2) {
                const h = (rand() ** 3 * 12 + 3) * trees
                if (points[x] < coast) pine(x, points[x], h, color)
            }
        }
    }
    function pine(x, y, h, color) {
        fill(color, x - .012 * h, y - h, .024 * h, h + 3)
        for (let k = 0; k < 5; k++) {
            const a = y - h * (1 - .137 * k)
            const b = h * (.056 + k * .03)
            c.beginPath()
            c.moveTo(x, a)
            for (let i = 6; i >= -6; i--) {
                c.lineTo(x + i / 6 * b, a + h * (.18 + rand() * .085 + abs(i) * .013))
            }
            c.fill()
        }
    }
    ridge(487, "#f99e77", .3, 162, 510)
    ridge(500, "#df7774", 1.6, 103, 510)
    ridge(512, "#a75471", 2.3, 96, 518, .4)
    fill(gradient(496, 720, [[0, "#f78b73"], [.34, "#ac647e"], [1, "#524370"]]), 0, 503, 1280, 217)
    for (let i = 0; i < 5100; i++) {
        const y = 503 + rand() ** 1.6 * 217, x = rand() * 1280
        const glow = abs(x - 875) < (rand() * 104 + 25) * (1 + (y - 500) / 156)
        fill(glow ? "#ffe785b6" : rand() < .5 ? "#58256139" : "#ffbca63b", x, y,
            rand() * 54 + 2, .35 + rand() * 1.7)
    }
    ridge(588, "#683965", 1.2, 140, 552, .85)
    ridge(678, "#37264b", .77, 121, 637, 1.6)
    for (const side of [-1, 1]) {
        for (let x = 0; x < 340; x += 2) {
            const y = 572 + x * .51 + sin(x * .03) * 12 + rand() * 12
            const b = side === -1 ? x : 1280 - x
            fill("#211c39", b, y, 3, 210)
            if (rand() < .39) pine(b, y, (310 - x) * (.09 + rand() ** 5 * .38) + 12, "#211c39")
        }
    }
    // Dither the smooth gradients to keep detail after video compression.
    const pixels = c.getImageData(0, 0, 1280, 720)
    for (let i = 0; i < pixels.data.length; i += 4) {
        const n = (rand() - .5) * 7
        for (let j = 0; j < 3; j++) pixels.data[i + j] += n
    }
    c.putImageData(pixels, 0, 0)
    return canvas
}

function wing(c, x, y, size, flap, tilt) {
    c.save()
    c.translate(x, y)
    c.scale(size, size)
    c.rotate(tilt)
    c.beginPath()
    c.moveTo(-1.1, .09)
    c.quadraticCurveTo(-.55, -.06, -.12, -.07)
    c.quadraticCurveTo(-.37, -.35 * flap, -.95, -.94 * flap)
    c.quadraticCurveTo(-.33, -.88 * flap, .2, -.09)
    c.lineTo(.47, -.09)
    c.quadraticCurveTo(.68, -.23, .83, -.06)
    c.lineTo(1, -.01)
    c.lineTo(.76, .01)
    c.quadraticCurveTo(.53, .12, .13, .12)
    c.quadraticCurveTo(-.16, .39 * flap, -.74, .72 * flap)
    c.quadraticCurveTo(-.47, .2 * flap, -.27, .12)
    c.lineTo(-1.04, .26)
    c.fill()
    c.restore()
}

export async function createScene(canvas, { capture = false } = {}) {
    const sim = await flock()
    const pos = sim.data("Transform")
    const c = canvas.getContext("2d")
    const bg = landscape()
    const pixels = bg.getContext("2d").getImageData(0, 0, 1280, 720)
    const sky = pixels.data.slice()
    let last = 0, target = 0, rise = 0, ms = 0
    const steer = event => {
        const rect = canvas.getBoundingClientRect()
        target = (event.clientY - rect.top) / rect.height * 360 - 180
    }
    const release = () => { target = 0 }
    canvas.addEventListener("pointermove", steer)
    canvas.addEventListener("pointerleave", release)
    return {
        count: sim.count,
        source: flight,
        replace: sim.replace,
        dispose() {
            canvas.removeEventListener("pointermove", steer)
            canvas.removeEventListener("pointerleave", release)
            sim.dispose()
        },
        render(t) {
            const dt = Math.max(0, Math.min(t - last, .1))
            last = t
            const before = performance.now()
            sim.step(dt)
            ms = .92 * ms + .08 * (performance.now() - before)
            const data = pixels.data
            data.set(sky)
            rise += (target - rise) * Math.min(1, dt * 5)
            // Map the flight coordinates onto several undulating ribbons in perspective.
            const tracks = new Float32Array(1600 * 3)
            for (let i = 0; i < tracks.length; i++) {
                const layer = floor(i / 1600)
                const x = i % 1600
                tracks[i] = 235 + rise + 63 * layer + 79 * sin(x * .005 + t * .54 + layer * .6)
                    + 55 * cos(x * .009 - t * .32 + layer * .95) + 22 * cos(t * 1.13 + x * .017)
            }
            const near = []
            for (let i = 0; i < sim.count; i++) {
                const a = i * 10
                const u = ((pos[a] % 1600) + 1600) % 1600
                const layer = i % 3
                const x = u - 160
                if (x < -70 || x > 1350) continue
                const f = pos[a + 2]
                const spread = 49 + 41 * sin(u * .008 + t + layer)
                const track = tracks[layer * 1600 + floor(u)]
                const depth = i / sim.count
                const y = track + sin(f) * spread * .76 + sin(pos[a + 1]) * (spread * 1.33 + 11)
                    + (depth > .993 ? 115 * cos(f) : 0)
                if (i >= 99300) {
                    const size = 2 + 34 * ((i - 99300) / 700) ** 23
                    near.push([x, y, size, sin(t * (8 + (i % 5)) + f * 6), sin(f + t) * .25])
                } else if (x >= 0 && x < 1279 && y >= 0 && y < 719) {
                    const index = (floor(y) * 1280 + floor(x)) * 4
                    const alpha = .33 + depth * .67
                    for (let k = 0; k < (depth < .87 ? 4 : 8); k += 4) {
                        data[index + k] += (30 - data[index + k]) * alpha
                        data[index + k + 1] += (21 - data[index + k + 1]) * alpha
                        data[index + k + 2] += (48 - data[index + k + 2]) * alpha
                    }
                }
            }
            c.putImageData(pixels, 0, 0)
            c.fillStyle = "#201735"
            for (const bird of near) wing(c, ...bird)
            c.fillStyle = "#fffac4"
            for (let i = 0; i < 155; i++) {
                const k = (i * 753) % 197
                const x = 878 + sin(502 * i) * (k * .39 + 33)
                c.fillRect(x, 509 + k, 16 * (.5 + .5 * sin(t * 4 + i)), 1.5)
            }
            if (!capture) {
                c.font = "bold 34px Arial"
                c.fillStyle = "#fff"
                c.fillText(sim.count.toLocaleString("en-US") + " birds", 40, 641)
                c.font = "18px monospace"
                c.fillText("BLOOD / WASM    " + ms.toFixed(2) + " ms per step", 42, 676)
            }
        },
    }
}
