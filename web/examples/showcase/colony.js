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
            const i=Math.floor((y-380)/78)
            if (x>418 && x<858 && i>=0 && i<mods.length) mod(i)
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
        if (menu) {
            box(401,307,478,323,"#080f19f7",11)
            text("Atmosphere mods",425,352,27)
            text("BLOOD",848,351,18,mint,"right",700,"monospace")
            mods.forEach(({name,detail},i)=>{
                const y=380+78*i, current=air.mod===i
                box(419,y,442,70,current?"#235346":capture&&i===1?"#405874":"#233349")
                text(name,437,y+29,22)
                text(detail,437,y+54,17,ash,"left",500)
                text(current?"✓":"+",836,y+45,26,mint,"right")
            })
        }
    }
    const actions=[
        [1.35,fail],
        [3.9,controls[2].click],
        [5.85,controls[3].click],
        [8.3,()=>mod(1)],
        [11.45,controls[2].click],
        [12.6,controls[0].click],
    ]
    return {
        air,
        dispose() {
            controller.abort()
            air.dispose()
        },
        async render(t) {
            if (capture) {
                while (action<actions.length && actions[action][0]<=t) await actions[action++][1]()
            }
            if(!paused) remainder+=Math.min(.25,Math.max(0,t-previous))*speed
            previous=t
            while (remainder>=stepSize) {
                air.step(scene.people)
                time+=stepSize
                remainder-=stepSize
            }
            scene.draw(c,time)
            map()
            scene.crew(c,time,air.closed,air.pressure)
            hud()
        },
    }
}
