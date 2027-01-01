import { simulation } from "./simulation.js"
import { mapArt, pitch, project, seed, strike } from "./city-map.js"

import { paint, sprite, waterfront } from "./city-traffic.js"
import { disaster } from "./city-impact.js"

const count = 10000
const travel = `namespace game
@derive(System)
pub fn travel(rows: Query<(Mut<Walker>, Move)>, dt: f32) {
    rows.each { mut p, v =>
        p.x += v.x * dt
    }
}`
const clamp = (v, low, high) => Math.max(low, Math.min(high, v))
function ease(t) {
    t = clamp(t, 0, 1)
    return t * t * (3 - 2 * t)
}
const mod = (a, m) => ((a % m) + m) % m
const screen = (n) => n.toLocaleString("en-US")

// Route geometry stays immutable. Only current progress and velocity live in the simulation.
function citizens(model) {
    const rnd = seed(523)
    const colors = paint
    const sprites = []
    for (const vehicle of [false, true])
        for (const color of colors)
            for (const axis of [0, 1])
                for (const dir of [-1, 1]) {
                    sprites.push(sprite(vehicle, color, axis, dir))
                }
    const walk = model.data("Walker")
    const speed = model.data("Move")
    const routes = []
    const lanes = new Map()
    for (let i = 0; i < count; i++) {
        const vehicle = i < 1720
        const axis = i >= 108 && rnd() < 0.49
        const dir = i < 108 ? (i%2 ? 1 : -1) : rnd() < 0.5 ? -1 : 1
        const side = rnd() < 0.5 ? -1 : 1
        let road = axis ? Math.floor(rnd() * 11) - 5 : side * (1 + Math.floor(rnd() * 5))
        if (axis && vehicle && rnd() < 0.18) road = 0
        if (i < 108) road = -1
        else if (vehicle && !axis && road === -1) road = -3
        const bridge = axis && road % 4 === 0
        const lane =
            road * pitch + dir * (vehicle ? 5.1 : bridge ? 11.4 : 14.5) + (rnd() - 0.5) * (vehicle ? 1.3 : 4.2)
        const low = axis && !bridge ? (side < 0 ? -pitch * 6 : pitch) : -pitch * 6
        const len = axis && !bridge ? pitch * 5 : pitch * 12
        const pace = i < 108 ? 32 : vehicle ? 30 + rnd() * 20 : 4.8 + rnd() * 3.3
        const icon = (vehicle ? 32 : 0) + Math.floor(rnd() * 8) * 4 + (axis ? 2 : 0) + (dir > 0 ? 1 : 0)
        walk[i] = i < 108 ? Math.floor(i/2)*32 + (dir>0? 3:12) : rnd() * len
        const key = [axis,road,dir,low].join("/")
        if (vehicle && i>=108) {
            if (!lanes.has(key)) lanes.set(key,[])
            lanes.get(key).push(i)
        }
        if (!vehicle) {
            const at = low+mod(walk[i]*dir,len)
            const margin=mod(at+pitch/2,pitch)-pitch/2
            if (Math.abs(margin)<34) walk[i]=mod(walk[i]+dir*(Math.sign(margin||1)*34-margin),len)
        }
        speed[i] = pace
        routes.push({ axis, dir, lane, pace, low, len, sprite: sprites[icon], vehicle })
    }
    // Leave clearance for the first pedestrian phase on the waterfront.
    for(const lane of lanes.values()) lane.forEach((i,j)=>{
        const r=routes[i]
        const at = r.axis ? -pitch+26+(j+.5)*(r.len-52)/lane.length : (j+.5)*r.len/lane.length
        walk[i]=mod((at-r.low)*r.dir,r.len)
    })
    return routes
}

export async function createScene(canvas, options = {}) {
    const model = await simulation(count, travel, { Walker: ["x"], Move: ["x"] })
    const world = mapArt()
    const routes = citizens(model)
    const c = canvas.getContext("2d")
    const capture = !!options.capture
    let last = 0,
        clock = 0,
        paused = false,
        speed = 1,
        green = false,
        journeys = 0,
        flash = -10
    const impact = disaster()
    let impactAt = capture ? 5.2 : Infinity
    const view = (x,y,z) => ({x:640-x*z,y:360-y*z,z})
    let focus = view(210,-42,4.9)
    let zoomStart
    function launch() {
        if (clock - impactAt < 3 && Number.isFinite(impactAt)) return
        impactAt = clock + 2.65
        zoomStart = { ...focus }
        drag.base = null
        paused = false
        speed = 1
    }
    const drag = { x: 0, y: 0, base: null }
    const actions = []
    function setGreen(value) {
        green = value
        flash = clock
    }
    function advance(dt) {
        if (paused || dt <= 0) return
        clock += dt * speed
        const walker = model.data("Walker"),
            move = model.data("Move")
        const delta = dt * speed
        // Stop approaching traffic during the red part of each light cycle.
        for (let i = 0; i < routes.length; i++) {
            const r = routes[i]
            const progress = walker[i]
            const upcoming = pitch - mod(progress, pitch)
            const near = upcoming > 12 && upcoming < 24
            const red = mod(clock + (r.axis ? 2.7 : 0), 5.4) < 2.4
            let factor = r.vehicle ? (green ? 1.62 : near && red ? 0.04 : 0.81) : green ? 1.2 : 1
            if (r.vehicle && !green && clock<2.65) {
                if(r.axis) {
                    const dist=(-pitch-r.low-mod(progress*r.dir,r.len))*r.dir
                    if(dist>0 && dist<118) factor=0
                } else if (Math.abs(r.lane+pitch)<12) factor=.81
            }
            if (clock >= impactAt) {
                const at = r.low + mod(progress*r.dir,r.len)
                const along = at-(r.axis ? strike.y : strike.x)
                const across = r.lane-(r.axis ? strike.x : strike.y)
                const d = along*along+across*across
                if (d < 186*186) factor = r.vehicle ? 0 : Math.sign(along || 1)*r.dir*3.7
            }
            move[i] = r.pace * factor
        }
        model.step(delta)
        let total = 0
        for (let i = 0; i < count; i++) total += Math.floor(walker[i] / routes[i].len)
        journeys = total
    }
    function boats() {
        for (let i = -3; i <= 3; i++) {
            const dir = i % 2 ? 1 : -1
            const x = mod(i * 270 + clock * 27 * dir + 970, 1940) - 970
            const y = dir * 41
            c.save()
            c.translate(...project(x, y))
            c.transform(dir, 0.49 * dir, -1, 0.49, 0, 0)
            c.fillStyle = "#b7f9ed70"
            c.beginPath()
            c.moveTo(0, 0)
            c.lineTo(-83, -16)
            c.lineTo(-17, 1)
            c.lineTo(-83, 17)
            c.closePath()
            c.fill()
            c.fillStyle = "#066587"
            c.fillRect(-25, -7, 49, 16)
            c.fillStyle = "#fcfff1"
            c.beginPath()
            c.moveTo(-23, -8)
            c.lineTo(20, -8)
            c.lineTo(29, 0)
            c.lineTo(19, 8)
            c.lineTo(-23, 8)
            c.closePath()
            c.fill()
            for (let j = -1; j <= 1; j++) {
                c.fillStyle = ["#ff7352", "#0b91b0", "#ffbc37"][j + 1]
                c.fillRect(j * 11 - 6, -5, 9, 10)
            }
            c.restore()
        }
    }
    function train() {
        for (const dir of [-1, 1]) {
            const origin = mod(clock * 71 + 1320 + dir * 480, 2280) - 1080
            for (let j = 0; j < 5; j++) {
                const x = (origin - j * 36) * dir,
                    y = dir * 124
                c.save()
                c.translate(...project(x, y, 6))
                c.transform(1, 0.49, 0, 1, 0, 0)
                c.fillStyle = "#121b364d"
                c.fillRect(-17, 6, 36, 4)
                c.fillStyle = "#ecf8fa"
                c.fillRect(-17, -4, 34, 9)
                c.fillStyle = "#133c58"
                c.fillRect(-17, 0, 34, 4)
                c.fillStyle = "#f06449"
                c.fillRect(-17, 4, 34, 2)
                c.fillStyle = "#7f97ae"
                c.fillRect(-17, -1, 34, 1)
                for (let n = -14; n < 16; n += 6) c.fillRect(n, 0, 1, 4)
                c.restore()
            }
        }
    }
    function flows() {
        if (green) {
            c.save()
            c.transform(1, 0.49, -1, 0.49, 0, 0)
            c.fillStyle = "#48ffd838"
            for (const side of [-1, 1]) c.fillRect(-1200, side * pitch - 9, 2400, 18)
            c.fillRect(-9, -1200, 18, 2400)
            c.strokeStyle = "#83ffda"
            c.lineWidth = 2.5
            c.beginPath()
            for (let i = -24; i < 24; i++) {
                const x = i * 40 + mod(clock * 47, 40)
                c.moveTo(x - 5, 139)
                c.lineTo(x, 144)
                c.lineTo(x - 5, 149)
                c.moveTo(x + 5, -139)
                c.lineTo(x, -144)
                c.lineTo(x + 5, -149)
                c.moveTo(-5, x - 5)
                c.lineTo(0, x)
                c.lineTo(5, x - 5)
            }
            c.stroke()
            c.restore()
        }
        const walker = model.data("Walker")
        const visible = []
        for (let i = 0; i < routes.length; i++) {
            const { axis, dir, lane, low, len, sprite } = routes[i]
            const at = low + mod(walker[i] * dir, len)
            const x = axis ? lane - at : at - lane,
                y = (lane + at) * 0.49
            if (
                x * focus.z + focus.x < -20*focus.z ||
                x * focus.z + focus.x > 1280+20*focus.z ||
                y * focus.z + focus.y < -14*focus.z ||
                y * focus.z + focus.y > 720+14*focus.z
            )
                continue
            if(clock >= impactAt) {
                const dx = (routes[i].axis ? lane:at)-strike.x, dy=(routes[i].axis ? at:lane)-strike.y
                if(dx*dx+dy*dy < 78*78) continue
            }
            visible.push({sprite,x,y})
        }
        visible.sort((a,b)=>a.y-b.y)
        for (const {sprite,x,y} of visible) c.drawImage(sprite,x-20,y-14,40,28)
        for (let i = -4; i < 5; i++)
            for (const side of [-1, 1]) {
                const [x, y] = project(i * pitch - 13, side * pitch - 13)
                c.fillStyle = "#324859"
                c.fillRect(x - 1, y - 14, 2, 14)
                c.fillRect(x - 3, y - 17, 6, 8)
                c.fillStyle = green || mod(clock, 5.4) >= 2.4 ? "#38ff9a" : "#ff5336"
                c.fillRect(x - 2, y - 16, 4, 4)
            }
    }
    function plate(x, y, w, h, r, fill, edge) {
        c.fillStyle = fill
        c.beginPath()
        c.roundRect(x, y, w, h, r)
        c.fill()
        if (edge) {
            c.lineWidth = 1.3
            c.strokeStyle = edge
            c.stroke()
        }
    }
    function text(value, x, y, size, color = "#fff", weight = 700, align = "left") {
        c.font = weight + " " + size + "px Arial, sans-serif"
        c.textAlign = align
        c.fillStyle = color
        c.fillText(value, x, y)
    }
    function button(x, y, w, h, run) {
        actions.push({ x, y, w, h, run })
    }
    function zoom(k,x=640,y=360) {
        zoomStart = undefined
        const z=clamp(focus.z*k,1.05,8.5)
        const scale=z/focus.z
        focus={x:x+(focus.x-x)*scale,y:y+(focus.y-y)*scale,z}
        bounds()
    }
    function bounds() {
        const z=focus.z
        focus.x=clamp(focus.x,1280-1100*z,1100*z)
        focus.y=clamp(focus.y,720-555*z,835*z)
    }
    function wheel(e) {
        if (capture) return
        e.preventDefault()
        zoom(Math.exp(-e.deltaY*.0016),...position(e))
    }
    function hud() {
        actions.length = 0
        const navy = "#112539f2",
            mint = "#5dffbd",
            faint = "#aec7d7"
        const top = 76
        c.save()
        c.shadowColor = "#0428496b"
        c.shadowBlur = 14
        c.shadowOffsetY = 5
        plate(32, top, 236, 109, 21, navy)
        plate(1100, top, 148, 57, 18, navy)
        plate(32, 571, 287, 74, 19, navy)
        plate(956, 571, 292, 74, 19, navy)
        c.restore()
        for (let k = 0; k < 3; k++) plate(53 + 9 * k, top + [21, 15, 24][k], 6, [16, 22, 13][k], 1.4, mint)
        text("METRO TIDE", 90, top + 35, 18, "#ebf6ff", 850)
        text(screen(count), 50, top + 86, 42, "#fff", 850)
        text("NPCs", 200, top + 85, 17, mint, 800)
        plate(1161, top + 8, 2, 41, 1, "#9fc5df42")
        if (paused) {
            c.fillStyle = mint
            c.beginPath()
            c.moveTo(1124, top + 17)
            c.lineTo(1143, top + 28)
            c.lineTo(1124, top + 39)
            c.fill()
        } else for (let k = 0; k < 2; k++) plate(1121 + k * 12, top + 17, 7, 23, 2, "#fff")
        text(speed + "×", 1204, top + 37, 24, "#fff", 800, "center")
        button(1100, top, 63, 57, () => {
            paused = !paused
        })
        button(1163, top, 85, 57, () => {
            speed = speed === 1 ? 2 : 1
        })
        text("TRIPS", 1104, 600, 14, faint)
        const goal = (Math.floor(journeys / 500) + 1) * 500
        text(screen(journeys), 976, 626, journeys >= 100000 ? 24 : journeys >= 10000 ? 32 : 39, "#fff", 850)
        text("/ " + screen(goal), 1104, 626, goal >= 100000 ? 14 : goal >= 10000 ? 17 : 20)
        const r = 20
        for (const [f, a] of [
            ["#3b5063", 1],
            [mint, (journeys % 500) / 500],
        ]) {
            c.beginPath()
            c.arc(1207, 608, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * a)
            c.strokeStyle = f
            c.lineWidth = 5
            c.stroke()
        }
        c.lineWidth = 3.5
        c.lineCap = "round"
        c.lineJoin = "round"
        c.strokeStyle = mint
        c.beginPath()
        c.moveTo(1202, 602)
        c.lineTo(1211, 608)
        c.lineTo(1202, 614)
        c.stroke()
        for (let i = 0; i < 3; i++) {
            c.beginPath()
            c.arc(63, 598 + i * 10, 3.6, 0, Math.PI * 2)
            c.fillStyle = i === 0 && !green ? "#ff6f54" : i === 2 && green ? mint : "#536674"
            c.fill()
        }
        text("Green wave", 83, 616, 22)
        plate(230, 590, 68, 36, 22, green ? mint : "#4c5d71")
        plate(green ? 266 : 235, 595, 26, 26, 16, green ? "#123748" : "white")
        button(32, 571, 287, 74, () => setGreen(!green))
        if (!capture) {
            plate(337,571,204,74,19,"#432334f5","#ff935d")
            const ready = !Number.isFinite(impactAt) || clock - impactAt >= 3
            text(ready?"Meteor":"Impact",414,616,23,"#fff4dc")
            for (const [r,col] of [[16,"#f54c25"],[10,"#ffb124"],[5,"#fff5b7"]]) {
                c.fillStyle=col
                c.beginPath()
                c.moveTo(379+r*1.5,608-r*1.5)
                c.arc(379,608,r,.35,4.35)
                c.fill()
            }
            button(337,571,204,74,launch)
            plate(1100,145,148,57,18,navy)
            text("−",1132,184,34,"white",600,"center")
            text("+",1210,184,34,"white",600,"center")
            button(1100,145,74,57,()=>zoom(.72))
            button(1174,145,74,57,()=>zoom(1/.72))
        }
        const elapsed = clock - flash
        if (elapsed < 1.1) {
            c.save()
            c.globalAlpha = 1 - elapsed / 1.1
            c.beginPath()
            c.arc(265, 608, 20 + 23 * elapsed, 0, Math.PI * 2)
            c.strokeStyle = mint
            c.lineWidth = 3
            c.stroke()
            c.restore()
        }
    }
    const position = (e) => {
        const r = canvas.getBoundingClientRect()
        return [((e.clientX - r.left) * 1280) / r.width, ((e.clientY - r.top) * 720) / r.height]
    }
    function down(e) {
        if (capture) return
        const [x, y] = position(e)
        const action = actions.find((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h)
        if (action) {
            action.run()
            return
        }
        zoomStart = undefined
        drag.base = { ...focus }
        drag.x = x
        drag.y = y
        canvas.setPointerCapture(e.pointerId)
    }
    function move(e) {
        if (!drag.base) return
        const [x, y] = position(e)
        focus.x = drag.base.x + x - drag.x
        focus.y = drag.base.y + y - drag.y
        bounds()
    }
    function release() {
        drag.base = null
    }
    canvas.addEventListener("wheel",wheel,{passive:false})
    canvas.addEventListener("pointerdown", down)
    canvas.addEventListener("pointermove", move)
    canvas.addEventListener("lostpointercapture", release)
    return {
        render(t) {
            const target = capture ? t : Math.min(t, last + 0.12)
            let at = last
            while (at < target - 0.00001) {
                const dt = Math.min(target - at, 1 / 30)
                advance(dt)
                at += dt
            }
            last = t
            const age=clock-impactAt
            if (capture) {
                const out=ease((t-1.5)/2.25), settle=ease((t-5.3)/2.75)
                const along=36+20*t
                focus=view((144+along)*(1-out)+out*(172+65*settle), ((along-144)*.49-7)*(1-out)+out*(-65-4*settle),6.35-5*out+.29*settle)
            } else if (zoomStart) {
                const k=ease((age+2.65)/1.12)
                const end=view(172,-65,1.35)
                for (const key of ["x","y","z"]) focus[key]=zoomStart[key]*(1-k)+end[key]*k
                if (k>=1) zoomStart=undefined
            }
            c.save()
            c.setTransform(canvas.width / 1280, 0, 0, canvas.height / 720, 0, 0)
            c.fillStyle = "#a3d8df"
            c.fillRect(0, 0, 1280, 720)
            c.save()
            c.translate(focus.x,focus.y)
            if(age>0 && age<2) {
                const shake=Math.exp(-3*age)*22
                c.translate(shake*Math.sin(92*age),shake*Math.cos(74*age))
            }
            c.scale(focus.z, focus.z)
            world.paint(c, "base")
            boats()
            world.paint(c, "waterline")
            waterfront(c)
            flows()
            train()
            world.paint(c, "city",age>=0)
            impact.ground(c,age)
            c.restore()
            const haze = c.createLinearGradient(0, 0, 0, 720)
            haze.addColorStop(0, "#d8f3ff7f")
            haze.addColorStop(0.39, "#fcf1e300")
            haze.addColorStop(0.74, "#ebf5ee00")
            haze.addColorStop(1, "#08335750")
            c.fillStyle = haze
            c.fillRect(0, 0, 1280, 720)
            impact.sky(c,age,focus)
            if(capture) c.globalAlpha=1-ease((t-3.25)/.45)
            if (!capture || t<3.7) hud()
            c.restore()
        },
        dispose() {
            canvas.removeEventListener("wheel",wheel)
            canvas.removeEventListener("pointerdown", down)
            canvas.removeEventListener("pointermove", move)
            canvas.removeEventListener("lostpointercapture", release)
            model.dispose()
            world.dispose()
        },
    }
}
