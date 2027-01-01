import { atmosphere, breach, doors, gate, mods, stepSize, width } from "./atmosphere.js"
import { createStation } from "./colony-art.js"

const ox=136, oy=91, tile=24
const roomNames=["HYDROPONICS","MEDBAY","COMMAND","REACTOR","QUARTERS","GALLEY","WORKSHOP","CARGO"]
const locations=[5,15,25.5,36]
const mint="#66f1c0", white="#f6f6ff", ash="#afbfcd", red="#ff7273", gold="#ffc86f"
const plate="#101928f7"
const coord = i => [ox+i%width*tile,oy+Math.floor(i/width)*tile]
const at = (x,y) => Math.floor((y-oy)/tile)*width+Math.floor((x-ox)/tile)
const timeLabel = s => Math.floor(s/60).toString().padStart(2,"0")+"∶"+Math.floor(s%60).toString().padStart(2,"0")

export async function createScene(canvas,{capture=false}={}) {
    const c=canvas.getContext("2d")
    const air=await atmosphere(), scene=createStation()
    const controller=new AbortController()
    let previous=0, time=0, remainder=0, speed=1, paused=false, overlay=false
    let menu=false, pending=false, notice="", expires=-1, inspected=breach, selected=-1, action=0
    let repair
    const signal=controller.signal
    const [hx,hy]=coord(breach+1)
    const gateClosed=()=>air.closed.has(gate[0])
    function message(text) {
        notice=text
        expires=time+2
    }
    async function mod(index) {
        if (pending) return
        pending=true
        try {
            await air.load(index,signal)
            repair=index===1 && air.leaking ? {before:air.pressure[breach],start:time} : undefined
            if (repair) {
                overlay=true
                inspected=breach
                selected=-1
            }
            message(mods[index].name+"  /  WASM loaded")
            menu=false
        } catch(error) {
            if (capture) throw error
            message("Mod error. Current system retained.")
        } finally { pending=false }
    }
    function fail() {
        inspected=breach
        selected=-1
        overlay=true
        air.puncture(!air.leaking)
        repair=air.mod===1 && air.leaking ? {before:air.pressure[breach],start:time} : undefined
    }
    const controls=[
        {x:20,w:152,title:()=>"Pressure",active:()=>overlay,click:()=>{overlay=!overlay}},
        {x:181,w:155,title:()=>air.leaking?"Patch hull":"Breach",active:()=>air.leaking,click:fail},
        {x:345,w:185,title:()=>gateClosed()?"Open airlock":"Seal airlock",active:gateClosed,click:()=>air.toggle(gate[0])},
        {x:539,w:154,title:()=>"Mods",active:()=>menu||air.mod!==0,click:()=>{menu=!menu}},
        {x:1091,w:80,title:()=>paused?"▶":"Ⅱ",active:()=>paused,click:()=>{paused=!paused}},
        {x:1180,w:80,title:()=>speed+"×",active:()=>speed>1,click:()=>{speed=speed===1?2:speed===2?4:1}},
    ]
    function click(e) {
        if (capture || pending) return
        const r=canvas.getBoundingClientRect()
        const x=(e.clientX-r.left)*1280/r.width, y=(e.clientY-r.top)*720/r.height
        if (y>=659 && y<707) {
            const button=controls.find(b=>x>=b.x && x<=b.x+b.w)
            if (button) { button.click(); return }
        }
        if (menu) {
            const i=Math.floor((y-333)/95)
            if (x>=130 && x<=683 && i>=0 && i<mods.length && (y-333)%95<86) mod(i)
            else menu=false
            return
        }
        if (y<75 && x>=256 && x<848) {
            selected=Math.floor((x-256)/74)
            return
        }
        if (x<ox || x>=1144 || y<oy || y>=619) return
        const i=at(x,y)
        if (i===breach+1) { fail(); return }
        if (gate.includes(i)||doors.includes(i)) air.toggle(i)
        if (air.row[i]>=0) { inspected=i; selected=-1 }
    }
    canvas.addEventListener("pointerdown",click,{signal})
    function box(x,y,w,h,fill,r=6) {
        c.beginPath();c.roundRect(x,y,w,h,r)
        c.fillStyle=fill;c.fill()
    }
    function text(value,x,y,size,color=white,align="left",weight=700,font="Arial") {
        c.font=weight+" "+size+"px "+font
        c.textAlign=align
        c.fillStyle=color
        c.fillText(value,x,y)
    }
    function map() {
        for (const i of air.tiles) {
            const [x,y]=coord(i), p=air.pressure[i]
            if (overlay) {
                c.fillStyle=p>98?"#34deb112":p>88?"#ddd37933":p>70?"#ffa5386b":p>49?"#fb5f368f":"#e31937a8"
                c.fillRect(x,y,tile,tile)
                if (p<70) {
                    c.strokeStyle="#ffbc8359"
                    c.lineWidth=.75
                    c.strokeRect(x,y,tile,tile)
                }
            }
        }
        for (const i of [...doors,...gate]) {
            const [x,y]=coord(i), side=gate.includes(i), shut=air.closed.has(i)
            c.save()
            c.translate(x+12,y+12)
            if (side) c.rotate(Math.PI*.5)
            if (shut) {
                box(-12,-11,24,22,"#101521",1)
                box(-10,-9,20,18,"#5e7587",1)
                box(-9,-8,18,5,"#94abba",0)
                box(-9,-2,18,4,"#301d2c",0)
                box(-6,-1,12,2,red,0)
            }
            for(const k of [-12,8]) {
                box(k,-11,4,22,"#060e18",0)
                box(k+1,-7,2,13,shut?red:mint,0)
            }
            c.restore()
        }
        roomNames.forEach((name,i)=>{
            const x=ox+(locations[i%4]+.5)*tile, y=oy+(i<4?0:21)*tile
            const w=name.length*9+18
            box(x-w/2,y+2,w,20,"#0e1925e6",3)
            text(name,x,y+17,13,"#dce9ee","center",700,"monospace")
        })
        const [x,y]=coord(inspected)
        c.strokeStyle=gold
        c.lineWidth=2
        c.strokeRect(x+1,y+1,22,22)
        if (air.leaking) {
            const intensity=.7+.3*Math.sin(time*10)
            const g=c.createRadialGradient(hx+8,hy+12,3,hx+8,hy+12,110)
            g.addColorStop(0,"#ff381df0")
            g.addColorStop(1,"#fe263900")
            c.fillStyle=g;c.globalAlpha=intensity;c.fillRect(hx-110,hy-110,232,232);c.globalAlpha=1
            box(hx,hy,24,24,"#080f1a",3)
            c.lineCap="round"
            for(let i=0;i<76;i++) {
                const p=(time*(.9+(i%6)*.16)+i*.618)%1
                const x=hx-36+p*188,y=hy+12+Math.sin(i*37)*((p-.2)**2*96+5)
                c.strokeStyle="rgba(208,242,255,"+(.78*(1-p))+")"
                c.lineWidth=1+i%3
                c.beginPath();c.moveTo(x,y);c.lineTo(x+22,y+Math.sin(i*37)*p*7);c.stroke()
            }
            box(hx+28,hy-48,119,28,"#961a36",4)
            text("AIR LEAK",hx+87,hy-28,17,white,"center")
        }
        if (overlay) {
            for (const x of [22,35]) {
                const pressure=air.pressure[width*11+x]
                const sx=ox+x*tile
                box(sx-49,oy+9*tile,98,27,"#101827ed",4)
                text(Math.round(pressure)+" kPa",sx,oy+9*tile+20,17,pressure<80?red:mint,"center")
            }
        }
    }
    function repairPanel() {
        if (!air.leaking && (!repair || time-repair.start>6.15)) return
        const pressure=air.pressure[breach]
        const restored=pressure>=100.5
        const sealed=repair && !air.leaking
        const color=sealed?mint:red
        const x=752, y=434
        const endpoint=hx+12
        c.save()
        c.lineWidth=3
        c.strokeStyle=color
        c.beginPath()
        c.moveTo(endpoint,hy+30)
        c.lineTo(endpoint,y)
        c.stroke()
        if (sealed) {
            // Switch from a venting hole to a welded plate only when the
            // replacement system has actually cleared the leak flag.
            box(hx-2,hy-3,29,31,"#0e2432",3)
            box(hx+1,hy,23,25,"#498e89",2)
            box(hx+4,hy+3,17,19,"#183343",1)
            c.beginPath()
            c.moveTo(hx+6,hy+12)
            c.lineTo(hx+11,hy+17)
            c.lineTo(hx+19,hy+7)
            c.stroke()
            box(hx+27,hy-48,120,28,"#184736",4)
            text("SEALED",hx+87,hy-28,17,mint,"center")
            const age=time-repair.start
            if (age<1.6) {
                for (let i=0; i<2;i++) {
                    const phase=age*.81-.3*i
                    if (phase<0 || phase>1) continue
                    c.globalAlpha=1-phase
                    c.beginPath()
                    c.arc(endpoint,hy+12,18+70*phase,0,Math.PI*2)
                    c.stroke()
                }
            }
        }
        c.restore()
        box(x,y,486,179,"#0b1222f7",15)
        box(x+1,y+13,5,150,color,3)
        text(sealed?"RAPID PATCH   /   MOD ACTIVE":"HULL BREACH   /   PRESSURE",x+27,y+36,20,color,"left",700,"monospace")
        if (sealed) {
            const before=String(Math.round(repair.before))
            text(before,x+26,y+91,46,ash)
            const gap=c.measureText(before).width
            text("→",x+gap+47,y+89,43,color)
            text(Math.round(pressure)+" kPa",x+gap+112,y+91,46,white)
        } else {
            text(Math.round(pressure)+" kPa",x+26,y+91,46,white)
            text("of 101 kPa",x+457,y+88,23,ash,"right",500)
        }
        box(x+27,y+106,430,11,"#34435b",5)
        box(x+27,y+106,430*Math.min(1,pressure/101),11,color,5)
        const status=sealed
            ? restored?"Hull sealed. Pressure restored.":"Hull sealed. Refilling with air…"
            : gateClosed()?"Airlock shut. Hull still leaking.":"Air escaping into space"
        text(status,x+27,y+155,25)
    }
    function modMenu() {
        box(110,263,593,366,"#0b1222fa",16)
        text("Atmosphere mods",136,311,32)
        text("BLOOD → WASM",673,309,18,mint,"right",700,"monospace")
        mods.forEach(({name,detail},i)=>{
            const y=333+95*i, current=air.mod===i
            const focus=i===1 && (capture||air.leaking) && !current
            box(130,y,553,86,focus?mint:current?"#204746":"#233349",9)
            text(name,149,y+36,27,focus?plate:white)
            text(detail,149,y+68,21,focus?"#153a34":ash,"left",500)
            text(current?"ON":"LOAD",659,y+35,18,focus?"#143e3c":mint,"right",700,"monospace")
        })
        if (capture) {
            const progress=Math.max(0,Math.min(1,(time-6.28)/1.17))
            c.save()
            c.translate(617+23*progress,675-211*progress*(2-progress))
            c.fillStyle=white
            c.strokeStyle="#101928"
            c.lineWidth=2.5
            const arrow=new Path2D("M0 0 L29 22 L16 23 L24 38 L17 42 L9 26 L0 35 Z")
            c.fill(arrow)
            c.stroke(arrow)
            c.restore()
        }
    }
    function hud() {
        box(0,0,1280,77,plate,0)
        box(0,76,1280,2,"#546476",0)
        text("LOW ORBIT",22,36,29)
        text("DECK 04   /   CREW 08",24,59,15,ash,"left",600,"monospace")
        for(let i=0;i<8;i++) {
            const x=256+74*i
            box(x,5,66,66,selected===i?"#415a69":"#202c40",4)
            scene.portrait(c,i,x+33,28,39)
            text(scene.people[i].name,x+33,65,15,white,"center")
        }
        const person=scene.people[selected]
        if (person) {
            const i=Math.floor(person.y)*width+Math.floor(person.x)
            if (air.row[i]>=0) inspected=i
        }
        const p=air.pressure[inspected]
        const offset=air.row[inspected]*4
        const label=selected>=0?person.name.toUpperCase():inspected===breach?"HULL SENSOR":"TILE "+inspected
        text(label,870,25,14,ash,"left",600,"monospace")
        text(p.toFixed(1)+" kPa",869,60,31,p<70?red:p<93?gold:mint)
        text("O₂    "+air.air[offset].toFixed(1)+" kPa",1078,32,17,white,"left",600,"monospace")
        text("CO₂   "+air.air[offset+2].toFixed(3)+" kPa",1078,56,16,ash,"left",600,"monospace")
        box(0,646,1280,74,plate,0)
        box(0,645,1280,2,"#546476",0)
        for(const [i,b] of controls.entries()) {
            const active=b.active()
            const tint=i===1?red:mint
            box(b.x,659,b.w,48,active?tint:"#2b3b51")
            if (i===4 && !paused) {
                box(1122,673,6,20,white,1)
                box(1134,673,6,20,white,1)
            } else text(b.title(),b.x+b.w/2,690,20,active?"#101826":white,"center")
        }
        const status = pending?"Compiling…":time<expires?notice:air.leaking?"Hull breach detected":mods[air.mod].name+"  /  "+timeLabel(time)
        text(status,716,690,19,air.leaking?red:mint)
        repairPanel()
        if (menu) modMenu()
    }
    const actions=[
        [1.35,fail],
        [3.9,controls[2].click],
        [5.15,controls[3].click],
        [8.7,()=>mod(1)],
        [12.45,controls[2].click],
        [14.6,controls[0].click],
    ]
    return {
        air,
        dispose() {
            controller.abort()
            air.dispose()
        },
        async render(t) {
            // A sparse preview still needs the full diffusion interval before each action.
            function advance(until) {
                if (!paused) remainder+=Math.max(0,until-previous)*speed
                previous=until
                while (remainder>=stepSize) {
                    air.step(scene.people)
                    time+=stepSize
                    remainder-=stepSize
                }
            }
            if (capture) {
                while (action<actions.length && actions[action][0]<=t) {
                    const [at,run]=actions[action++]
                    advance(at)
                    await run()
                }
            } else previous=Math.max(previous,t-.25)
            advance(t)
            scene.draw(c,time)
            map()
            scene.crew(c,time,air.closed,air.pressure)
            hud()
        },
    }
}
