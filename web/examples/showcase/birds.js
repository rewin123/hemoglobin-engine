import { swallow } from "./swallow.js"
import { flight, fastFlight, flock, seed } from "./bench.js"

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

function swift(c, x, y, span, phase, bank) {
    c.save()
    c.translate(x,y)
    c.rotate(bank)
    c.scale(span,span)
    const tip = .59*cos(phase-.7)
    const wrist = .32*cos(phase)
    c.beginPath()
    c.moveTo(-.28,.01)
    c.lineTo(-.63,-.09)
    c.lineTo(-.48,.02)
    c.lineTo(-.63,.12)
    c.lineTo(-.23,.06)
    c.quadraticCurveTo(-.1,.15,.29,.03)
    c.lineTo(.44,0)
    c.quadraticCurveTo(.31,-.16,.15,-.06)
    c.lineTo(-.28,.01)
    c.fill()
    for (const d of [-1,1]) {
        c.beginPath()
        c.moveTo(.13,0)
        c.quadraticCurveTo(.17,d*.2-wrist,-.3+d*.12,d*.39-tip)
        c.quadraticCurveTo(-.11,d*.23-wrist,-.23,.02)
        c.fill()
    }
    c.restore()
}

// The live scene and all four benchmark snapshots use exactly the same painter.
function painter(c, initial) {
    const count = initial.length / 10
    const bg = landscape()
    const pixels = bg.getContext("2d").getImageData(0, 0, 1280, 720)
    const sky = pixels.data.slice()
    const tracks = new Float32Array(1600*3)
    // Keep the closest swallows in separated flight lanes. The x offset is
    // fixed at spawn, so the actual rate of travel comes from the WASM system.
    const lanes = [[-75,333,116],[860,315,104],[112,168,136],[559,310,159],[265,231,224]]
    const offsets=lanes.map(([x],i)=> x-initial[(count-lanes.length+i)*10])
    return function drawFrame(pos, v, t, speed, rise) {
        const data = pixels.data
        data.set(sky)
        // Map the flight coordinates onto several undulating ribbons in perspective.
        for (let i = 0; i < tracks.length; i++) {
            const layer = floor(i / 1600)
            const x = i % 1600
            tracks[i] = 239 + rise + 48 * layer + 61 * sin(x * .005 + t * .54 + layer * .6)
                + 48 * cos(x * .009 - t * .32 + layer * .95) + 22 * cos(t * 1.13 + x * .017)
        }

        for (let i = 0; i < count-650; i++) {
            const a = i * 10
            const u = ((pos[a] % 1600) + 1600) % 1600
            const layer = i % 3
            const x = u - 160
            if (x < -70 || x > 1350) continue
            const f = pos[a + 2]
            const spread = 30 + 23 * sin(u * .008 + t + layer)
            const track = tracks[layer * 1600 + floor(u)]
            const depth = i / count
            const y = track + sin(f) * spread * .76 + sin(pos[a + 1]) * (spread * 1.33 + 11)
            if (x >= 0 && x < 1279 && y >= 0 && y < 719) {
                const index = (floor(y) * 1280 + floor(x)) * 4
                const alpha = .14 + depth * .37
                for (let k = 0; k < (depth < .96 ? 4 : 8); k += 4) {
                    data[index + k] += (30 - data[index + k]) * alpha
                    data[index + k + 1] += (21 - data[index + k + 1]) * alpha
                    data[index + k + 2] += (48 - data[index + k + 2]) * alpha
                }
            }
        }
        c.putImageData(pixels, 0, 0)
        c.fillStyle = "#fffac4"
        for (let i = 0; i < 155; i++) {
            const k = (i * 753) % 197
            const x = 878 + sin(502 * i) * (k * .39 + 33)
            c.fillRect(x, 509 + k, 16 * (.5 + .5 * sin(t * 4 + i)), 1.5)
        }
        // Perspective layers. Leave time and the landscape running normally
        // when the user accelerates the system. Only flight changes speed.
        c.fillStyle="#262039"
        for(let i=count-650;i<count;i++) {
            const a=10*i, k=i-count+lanes.length
            const phase=pos[a+2], phi=phase*7+t*(9+i%5)
            const u=pos[a]+(k<0 ? 0 : 160+offsets[k])
            const x=((u%1600)+1600)%1600-160
            const relative=(i-count+650)/645
            const size=k<0?3.8+65*relative**13:lanes[k][2]
            if(x < -size || x>1280+size) continue
            const y=(k<0 ? 275+sin(pos[a+1])*189+sin(phase)*93+cos(x*.004+phase)*46
                : lanes[k][1]+32*sin(phase)+16*sin(x*.004+phase))+rise
            const pitch=.12*cos(phase+t*.8)+.05*sin(phi)
            const bank=.17*sin(.9*t+phase)
            if(size<27) {
                swift(c,x,y,size,phi,pitch)
                continue
            }
            const draw = (xPos,alpha)=>{
                c.globalAlpha=alpha
                swallow(c,xPos,y,size,phi,bank,pitch)
            }
            if(abs(speed)>4) {
                const blur=Math.min(84,abs(speed*v[3*i])/24)*Math.sign(speed)
                draw(x-blur*.61,.09)
                draw(x-blur*.32,.2)
            }
            draw(x,1)
        }
    }
}

// The readback is deliberately outside the timed simulation loop.
export function compareFrames(initial, velocity, positions, time) {
    const canvas = document.createElement("canvas")
    canvas.width = 1280
    canvas.height = 720
    const c = canvas.getContext("2d", { willReadFrequently: true })
    const render = painter(c, initial)
    let reference
    for (const [name, pos] of Object.entries(positions)) {
        render(pos, velocity, time, 1, 0)
        const data = c.getImageData(0, 0, canvas.width, canvas.height).data
        if (!reference) reference = data
        else if (data.some((value, i) => reference[i] !== value)) {
            throw new Error(name + " rendered a different frame")
        }
    }
    return canvas.width * canvas.height
}

export async function createScene(canvas, { capture = false } = {}) {
    const sim = await flock()
    const pos = sim.data("Transform")
    const v = sim.data("LinearVelocity")
    const c = canvas.getContext("2d")
    const paint = painter(c, pos)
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
        fastSource: fastFlight,
        replace: sim.replace,
        dispose() {
            canvas.removeEventListener("pointermove", steer)
            canvas.removeEventListener("pointerleave", release)
            sim.dispose()
        },
        render(t) {
            const dt = Math.max(0, Math.min(t - last, .1))
            last = t
            const oldX = pos[0]
            const before = performance.now()
            sim.step(dt)
            ms = .92 * ms + .08 * (performance.now() - before)
            rise += (target - rise) * Math.min(1, dt * 5)
            const speed = dt > 0 ? (pos[0]-oldX)/(dt*v[0]) : 1
            paint(pos, v, t, speed, rise)
            if (!capture) {
                c.font = "bold 34px Arial"
                c.fillStyle = "#fff"
                c.fillText(sim.count.toLocaleString("en-US") + " birds", 40, 641)
                if (speed > 1.1) c.fillText(speed.toFixed(1)+"×", 295, 641)
                c.font = "18px monospace"
                c.fillText("BLOOD / WASM    " + ms.toFixed(2) + " ms per step", 42, 676)
            }
        },
    }
}
