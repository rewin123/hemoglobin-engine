import { createWorld, Transform, ChildOf, GlobalTransform, propagateTransforms } from "hemoglobin-engine"
import { seed } from "./bench.js"

const grass = ["#b7e454","#84b843","#5c9a46"]
const earth = ["#ea954e","#bc6740","#86453b"]
const rock = ["#baadab","#887e8c","#605a77"]
const skyRock = ["#aa9fc2","#8d7b9e","#6f628c"]
const path = ["#ffe6a1","#de9957","#bb6e43"]
const pond = ["#6ff6fb","#21d4e5","#209ec9"]
const bark = ["#f5ae5c","#995638","#683744"]
const coral = ["#ff8d53","#ed4b3b","#ad3346"]
const cream = ["#fffcdf","#ffe4b1","#fab677"]
const glass = ["#9fe7f4","#3685ac","#2f546c"]
const pine = ["#74d74f","#3baf57","#268567"]
const mint = ["#94e684","#5ecb81","#30978b"]
const project = (x,y,z) => [640 + 39 * (x-z), 412 + 18 * (x+z) - 39 * y]
const key = (x,y,z) => x + "/" + y + "/" + z

export async function createScene(canvas, { capture = false } = {}) {
    const c = canvas.getContext("2d")
    const w = await createWorld()
    const rotor = w.spawn(Transform())
    const sails = [[1,0],[0,1],[-1,0],[0,-1]].map(([x,y]) =>
        w.spawn(ChildOf(rotor), Transform({ x, y })))
    const blocks = new Map()
    const rand = seed(20)
    let stock = 3, build = false, faces = [], pointer, hover, tick = 0, time = 0
    const dust = []

    function put(x, y, z, color, locked = false) {
        blocks.set(key(x,y,z), { x,y,z,color,locked,r: rand() })
    }
    const trees = [[-5,-1], [-5,2], [-2,4], [3,-4], [5,-1], [2,4], [-3,-4]]
    for (let x = -6; x <= 6; x++) for (let z = -6; z <= 6; z++) {
        const d = Math.hypot(x,z)
        if (d > 5.68 + rand() * 1.27 && !(x === 0 && z === 6)) continue
        const top = x < -3 || z < -3 ? 2 : 1
        const base = Math.ceil(-4.8 + d * .53 + rand() * 1.7)
        const protectedTile = trees.some(([a,b]) => a === x && b === z)
        for (let y = base; y <= top; y++) {
            const water = x === 0 && z >= 1 || x === -1 && z >= 2 && z <= 3
            const road = z === 0 && x > -3 || x === 2 && z <= 2 && z > -4
            put(x,y,z, y === top ? water ? pond : road ? path : grass :
                y === top-1 ? earth : rand() < .4 ? skyRock : rock,
                y === base || y === top && (protectedTile || water || x === -2 && z === -2))
        }
    }

    function poly(color, points, edge = false) {
        const p = new Path2D()
        for (const [x,y] of points) p.lineTo(x,y)
        p.closePath()
        c.fillStyle = color
        c.fill(p)
        if (edge) {
            c.lineWidth = .8
            c.strokeStyle = "#341e5024"
            c.stroke(p)
        }
        return p
    }
    function cube(x,y,z,sz,h,color,block) {
        const [u,v] = project(x,y,z)
        const a = 39 * sz, b = 18 * sz, d = h * 39
        const l = [u-a,v], r = [u+a,v], m = [u,v+b], bottom = [u,v+b+d]
        const left = poly(color[1],[l,m,bottom,[u-a,v+d]],true)
        const right = poly(color[2],[m,r,[u+a,v+d],bottom],true)
        const top = poly(color[0],[l,[u,v-b],r,m],true)
        if (block) {
            faces.push({block,p:left,delta:[0,0,1]}, {block,p:right,delta:[1,0,0]}, {block,p:top,delta:[0,1,0]})
        }
        if (color === grass && block) {
            poly(earth[1],[[u-a,v+8],[u,v+b+8],bottom,[u-a,v+d]])
            poly(earth[2],[[u,v+b+8],[u+a,v+8],[u+a,v+d],bottom])
            for (let k = 0; k < 6; k++) {
                const f = (block.r * (k + 1) * 48) % 1
                const b = k * 6 - 31
                c.fillStyle = k % 2 ? "#f5ffad" : "#93cb49"
                c.fillRect(u+b,v+f*6-3,4,2)
                c.fillStyle = "#9e4a37"
                c.fillRect(u+b,v+26+f*8,5,4)
            }
        }
    }
    function tree(x,y,z,idx) {
        const leaf = idx % 3 === 0 ? coral : idx % 2 ? pine : mint
        const h = 1.3 + (idx % 3) * .27
        cube(x,y+h,z,.32,h,bark)
        cube(x,y+h+.36,z,1.5,.72,leaf)
        cube(x,y+h+1,z,1.12,.75,leaf)
        cube(x+.1,y+h+1.35,z,.77,.45,leaf)
        cube(x+.56,y+h+.42,z+.41,.63,.52,leaf)
    }
    function windmill() {
        const x = -2, z = -2
        cube(x,1.35,z,2.24,.38,rock)
        cube(x,2.72,z,1.94,1.37,cream)
        cube(x,2.91,z,2.02,.19,bark)
        cube(x,4.17,z,1.66,1.26,cream)
        for (let j = 0; j < 5; j++) cube(x,4.48+j*.3,z,2.28-j*.42,.35,coral)
        cube(x,2.23,z+.97,.51,.91,bark)
        cube(x+.97,2.43,z,.37,.54,glass)
        cube(x+.84,3.78,z,.36,.51,glass)
        const [u,v] = project(x,4.24,z+1.05)
        for (const blade of sails) {
            const g = w.get(blade,GlobalTransform)
            c.save()
            c.translate(u,v)
            c.transform(1,.46,0,1,0,0)
            c.transform(g.x,-g.y,g.y,g.x,0,0)
            c.fillStyle = "#683844"
            c.fillRect(0,-4,104,9)
            for (let j = 0; j < 6; j++) {
                c.fillStyle = j < 5 ? "#fff9cf" : "#f6643c"
                c.fillRect(32+j*12,-23,11,20)
            }
            c.restore()
        }
        cube(x,4.4,z+1.05,.31,.31,bark)
    }
    function water() {
        const [u,v] = project(0,1,6)
        for (let k = 0; k < 13; k++) {
            const x = u - 39 + k * 6
            const y = v + 18 - Math.abs(x - u) * .46
            const grad = c.createLinearGradient(0,y,0,y+231)
            grad.addColorStop(0,k%3 ? "#33def9" : "#8cffff")
            grad.addColorStop(1,"#37dbff00")
            c.fillStyle=grad
            c.fillRect(x,y,7,260)
            c.fillStyle="#e7ffffba"
            c.fillRect(x,y + (k*35 + time*155)%176,4,17)
        }
    }
    function background() {
        const g = c.createLinearGradient(0,0,0,720)
        g.addColorStop(0,"#40a7ed")
        g.addColorStop(.61,"#a9edf7")
        g.addColorStop(1,"#ffefce")
        c.fillStyle=g
        c.fillRect(-300,-200,1990,1100)
        const r = seed(921)
        for (let i=0;i<32;i++) {
            const x = ((r()*2000 + time*(9 + i%8))%2000)-430, y = r()*740
            c.fillStyle=i%2 ? "#ffffff99" : "#ffffff52"
            c.fillRect(x,y,240,22)
            c.fillRect(x+69,y-21,111,21)
            c.fillRect(x+41,y+22,155,12)
        }
        for (const [x,y,s] of [[127,262,.5],[1087,137,.32],[1224,479,.58],[38,551,.29]]) {
            c.save()
            c.translate(x,y+7*Math.sin(time*.6 + x))
            c.scale(s,s)
            c.translate(-640,-412)
            for (let h = 3; h >= 0; h--) cube(0,-h,0,3.55-h*.7,1,h===0?grass:rock)
            tree(0,0,0,2)
            c.restore()
        }
    }
    function edit(face) {
        if (!face) return
        const {x,y,z,locked} = face.block
        const [a,b,d] = face.delta
        if (build) {
            if (!stock || Math.abs(x+a)>9 || Math.abs(z+d)>9 || blocks.has(key(x+a,y+b,z+d)) || y+b > 6) return
            put(x+a,y+b,z+d,grass)
            stock--
        } else {
            if (locked || !blocks.delete(key(x,y,z))) return
            stock++
        }
        for (let i=0;i<26;i++) {
            const [u,v] = project(x,y,z)
            dust.push({ u,v,start:time,vx:(rand()-.5)*164,vy:rand()*167, size:3+6*rand() })
        }
    }
    function shortcut(e) {
        if (e.key === "1" || e.key === "2") build = e.key === "2"
    }
    window.addEventListener("keydown",shortcut)
    const hit = (x,y) => faces.findLast(face => c.isPointInPath(face.p,x,y))
    function move(e) {
        const r = canvas.getBoundingClientRect()
        pointer = [(e.clientX-r.left)*1280/r.width,(e.clientY-r.top)*720/r.height]
    }
    function click(e) {
        move(e)
        const [x,y] = pointer
        if (y>=615 && y<=682 && x>=403 && x<=730) build = x>=567
        else edit(hit(x,y))
    }
    canvas.addEventListener("pointermove",move)
    canvas.addEventListener("pointerdown",click)
    function box(x,y,width,height,color) {
        c.beginPath()
        c.roundRect(x,y,width,height,17)
        c.fillStyle=color
        c.fill()
    }
    function label(text,x,y,size,color="#fff") {
        c.fillStyle=color
        c.font = "bold " + size + "px Arial"
        c.fillText(text,x,y)
    }
    return {
        get stock() { return stock },
        dispose() {
            canvas.removeEventListener("pointermove",move)
            canvas.removeEventListener("pointerdown",click)
            window.removeEventListener("keydown",shortcut)
            w.close()
        },
        render(t) {
            time = t
            w.insert(rotor,Transform({rz: -t * .94}))
            w.runSystem(propagateTransforms)
            if (capture) {
                const actions = [[2,3,1,2],[2.7,4,1,1],[3.4,3,1,1],[4.6,3,0,2],[5.3,4,0,1],[6,3,0,1],[6.7,3,1,1]]
                const next = actions[tick]
                if (next) {
                    const [at,x,y,z] = next
                    pointer = project(x,y,z)
                    build = tick >= 3
                    while (tick < actions.length && t >= actions[tick][0]) {
                        const [,x,y,z] = actions[tick]
                        build = tick >= 3
                        const block = blocks.get(key(x,y,z))
                        if (block) edit({block,delta:[0,1,0]})
                        tick++
                    }
                } else pointer = null
            }
            background()
            faces=[]
            const list = [...blocks.values()].sort((a,b) => a.x+a.z-b.x-b.z || a.y-b.y)
            for (const block of list) {
                const { x,y,z,color,r } = block
                if ([key(x+1,y,z),key(x,y+1,z),key(x,y,z+1)].every(k => blocks.has(k))) continue
                cube(x,y,z,1,1,color,block)
                if (color === pond) {
                    const [u,v]=project(x,y,z)
                    c.fillStyle="#f6fffc"
                    c.fillRect(u-9+9*Math.sin(t*3+x+z),v,16,3)
                    if (z===6) water()
                }
                if (color===grass && !blocks.has(key(x,y+1,z))) {
                    const k=trees.findIndex(([a,b])=>a===x && b===z)
                    if (k>=0) tree(x,y,z,k)
                    else if (r>.63) {
                        for (let i=0;i<3;i++) {
                            cube(x-.3+i*.29,y+.17,z+.19*Math.sin(i*9),.075,.17,pine)
                            cube(x-.3+i*.29,y+.25,z+.19*Math.sin(i*9),.135,.09,i===0?coral:path)
                        }
                    }
                }
                if (x===-2 && z===-2 && y===1) windmill()
            }
            hover = pointer && hit(...pointer)
            if (hover) {
                c.strokeStyle="#fffde0"
                c.lineWidth=3
                c.stroke(hover.p)
                c.fillStyle="#fffffe55"
                c.fill(hover.p)
            }
            for (let i=dust.length-1;i>=0;i--) {
                const d=dust[i], age=t-d.start
                if (age>.62) { dust.splice(i,1); continue }
                c.fillStyle = [grass[0],cream[0],earth[2],coral[0]][i%4]
                c.fillRect(d.u+d.vx*age,d.v-d.vy*age+300*age*age,d.size,d.size)
            }
            box(34,39,267,70,"#0c213bee")
            label("CLOUD QUARRY",97,83,23)
            poly(grass[0],[[51,68],[67,60],[83,68],[67,76]])
            poly(grass[1],[[51,68],[67,76],[67,91],[51,83]])
            poly(grass[2],[[83,68],[67,76],[67,91],[83,83]])
            box(399,610,482,77,"#0c213bee")
            box(build?565:408,619,151,59,"#55f3c1")
            label("1   Mine",440,657,22,build?"#fff":"#12233c")
            label("2   Build",598,657,22,build?"#12233c":"#fff")
            label(stock+" blocks",748,657,23)
        }
    }
}
