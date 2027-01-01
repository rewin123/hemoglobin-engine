import { project, seed, strike, surface } from "./city-map.js"

const tau = Math.PI * 2
const limit = x => Math.max(0, Math.min(1,x))
const [cx, cy] = project(strike.x, strike.y)

function poly(c, fill, points) {
    c.beginPath()
    for (const [x,y] of points) c.lineTo(x,y)
    c.closePath()
    c.fillStyle=fill
    c.fill()
}
function line(c, color, w, x, y, u, v) {
    c.beginPath()
    c.moveTo(x,y)
    c.lineTo(u,v)
    c.strokeStyle=color
    c.lineWidth=w
    c.stroke()
}
function blob(c,x,y,r,colors) {
    const g=c.createRadialGradient(x,y,0,x,y,r)
    for (let i=0;i<colors.length;i++) g.addColorStop(i/(colors.length-1),colors[i])
    c.fillStyle=g
    c.fillRect(x-r,y-r,r*2,r*2)
}
function glow(colors) {
    const c=surface(128,128)
    blob(c,64,64,64,colors)
    return c.canvas
}
// A turbulent radial profile avoids smooth overlapping discs in the fireball.
function cloud(colors,key) {
    const c=surface(192,192)
    const src=glow(colors).getContext("2d").getImageData(0,64,64,1).data
    const image=c.createImageData(192,192), rnd=seed(key)
    const field=Float32Array.from({length:128*128},()=>rnd()-.5)
    function noise(x,y) {
        const i=Math.floor(x), j=Math.floor(y), k=i+j*128
        const u=x-i, v=y-j
        return (field[k]*(1-u)+field[k+1]*u)*(1-v)+(field[k+128]*(1-u)+field[k+129]*u)*v
    }
    for(let y=0;y<192;y++) for(let x=0;x<192;x++) {
        let f=0
        for(let n=3;n<=96;n*=2) f+=noise(n*x/192,n*y/192)*Math.pow(3/n,.7)
        const d=limit(Math.hypot(x-96,y-96)/96+f*.45)
        const ix=4*Math.round((1-d)*63), out=4*(y*192+x)
        for(let k=0;k<4;k++) image.data[out+k]=src[ix+k]
    }
    c.putImageData(image,0,0)
    return c.canvas
}

function stamp(c, image, x, y, size, alpha=1) {
    if (size<=0 || alpha<=0) return
    c.globalAlpha=limit(alpha)
    c.drawImage(image,x-size,y-size,size*2,size*2)
    c.globalAlpha=1
}

// A broken, sunken basalt rim and a web of cooling fissures. Rasterised once.
function scar() {
    const rnd=seed(881)
    const c=surface(440,240,2)
    c.translate(220,120)
    c.scale(1,.53)
    blob(c,0,0,208,["#130f28","#1a1623f7","#322230cf","#28121a00"])
    const ring=Array.from({length:91},(_,i)=>[i*tau/91,.89+rnd()*.21])
    function edge(r,z,color) {
        poly(c,color,ring.map(([a,k])=>[Math.cos(a)*r*k,Math.sin(a)*r*k+z]))
    }
    for(let i=0;i<42;i++){
        const a=rnd()*tau, length=97+rnd()*98
        let x=0,y=0
        for(let d=50;d<length;d+=13){
            const u=Math.cos(a)*d+rnd()*11, v=Math.sin(a)*d+rnd()*11
            line(c,"#271d28b9",4*(1-d/length),x,y,u,v)
            x=u;y=v
        }
    }
    edge(142,0,"#4d3840")
    edge(132,-5,"#a3634c")
    edge(125,-5,"#ff8832")
    edge(122,-3,"#251e2a")
    edge(111,10,"#923025")
    edge(96,17,"#f9420e")
    edge(81,20,"#ffb522")
    edge(74,20,"#ad270f")
    for(let i=0;i<620;i++){
        const a=rnd()*tau, d=120+rnd()**1.5*67
        const x=d*Math.cos(a), y=d*Math.sin(a)
        const r=(1.5+rnd()*13)*(1-(d-120)/94)
        const top=[x+r*(rnd()-.6),y-r*1.55]
        poly(c,"#1d1626d1",[[x-r,y],top,[x+r*1.5,y+r*.46]])
        poly(c,i%7===0?"#ff7120":i%3===0?"#aa7160":"#775552",[[x-r,y],top,[x+r*.25,y-r*.42]])
    }
    for(let i=0;i<340;i++){
        const a=rnd()*tau, d=Math.sqrt(rnd())*88
        const x=d*Math.cos(a), y=18+d*Math.sin(a), r=1+rnd()*14
        poly(c,i%3?"#451c22":"#1f1721",[[x-r,y],[x,y-r*.8],[x+r,y-r*.28],[x+r*.4,y+r*.7]])
    }
    for(let i=0;i<21;i++){
        let x=0,y=17
        const angle=i*tau/21
        for(let d=8;d<94;d+=9){
            const u=Math.cos(angle)*d+rnd()*15, v=17+Math.sin(angle)*d+rnd()*15
            line(c,"#ff5f13",2.8,x,y,u,v)
            line(c,"#ffe24d",1,x,y,u,v)
            x=u;y=v
        }
    }
    blob(c,0,18,94,["#fff096","#ff9c0b9a","#ff2b0000"])
    return c.canvas
}

function meteor() {
    const c=surface(200,200,1.5), rnd=seed(19)
    c.translate(100,100)
    const rim=Array.from({length:29},(_,i)=>{
        const a=i*tau/29,r=80+rnd()*15
        return [Math.cos(a)*r,Math.sin(a)*r]
    })
    poly(c,"#fff4aa",rim)
    c.scale(.95,.95)
    poly(c,"#ff590d",rim)
    c.save()
    c.clip()
    for(let i=0;i<118;i++) {
        const x=rnd()*170-83,y=rnd()*172-85,r=11+rnd()*29
        const top=[x-r*.37,y-r],right=[x+r,y-r*.26],foot=[x+r*.1,y+r*.5],left=[x-r,y-r*.2]
        poly(c,i%4===0?"#ba3210":"#5b1c1f",[left,top,right,foot])
        poly(c,i%3===0?"#701f1a":"#301524",[top,right,foot])
        poly(c,i%3===0?"#f74a0d":"#872519",[left,top,[x,y]])
        line(c,i%3?"#ff5e0b":"#fff169",1.7,...left,...top)
    }
    c.restore()
    return c.canvas
}

export function disaster() {
    const rnd=seed(731)
    const rubble=scar(), rock=meteor()
    const fire=cloud(["#fffbdc","#fff279","#ffa511","#ff4a06ee","#ff260000"],158)
    const smoke=cloud(["#2a2730","#433841f9","#645057c4","#8d675600"],321)
    const ash=cloud(["#afa299f5","#b3998bec","#be987f85","#dfb79900"],572)
    const light=glow(["#fff1a3ff","#ff8c06b4","#ff25004f","#ff1b0000"])
    const sparks=Array.from({length:320},(_,i)=>({
        angle:rnd()*tau, size:1+rnd()**2*10, mag:rnd(), phase:rnd(), spin:rnd()*14-7,
        velocity:100+rnd()*410, up:140+rnd()*570, tone:i%5,
    }))

    function ground(c,t) {
        if(t<0) return
        c.save()
        c.translate(cx,cy)
        c.drawImage(rubble,-220,-120,440,240)
        c.scale(1,.52)
        stamp(c,light,0,14,160+8*Math.sin(t*6),.7)
        c.restore()
    }

    function approach(c, t, x, y) {
        const s=limit(1+t/1.63)
        const k=.51*s+.49*s*s
        const u=-96+(x+96)*k, v=-87+(y+14)*k
        const a=Math.atan2(y+14,x+96), r=26+58*k
        c.save()
        c.translate(u,v)
        c.rotate(a)
        c.scale(r,r)
        stamp(c,light,0,0,4.5,.85)
        // Trail particles use their birth times and advect backwards along the trajectory.
        for(let i=0;i<125;i++) {
            const p=sparks[i], life=(p.phase+s*1.7)%1
            const d=life*9, cross=(p.mag-.5)*(1+life*2.4)
            stamp(c,smoke,-d,cross,1+life,.75*(1-life))
        }
        const flame=c.createLinearGradient(-8,0,.2,0)
        flame.addColorStop(0,"#ff430000")
        flame.addColorStop(.55,"#ff3400b5")
        flame.addColorStop(.84,"#ff9e09")
        flame.addColorStop(1,"#fffdd5")
        for(let j=0;j<4;j++) {
            const w=1.58-j*.24
            poly(c,flame,[[-8,0],[-1.3,-w],[.39,-w*.7],[1,0],[.39,w*.7],[-1.3,w]])
        }
        for (let i=0;i<96;i++) {
            const p=sparks[i],life=(p.phase+s*2.3)%1
            const d=life*7, cross=(p.mag-.5)*(1.6+life)
            stamp(c,fire,-d,cross,.38+p.size*.073,1-life)
        }
        for(const p of sparks) {
            const life=(p.phase+s*1.6)%1
            const d=life*9, cross=(p.mag-.5)*(2.3+life*4.4)
            c.globalAlpha=1-life
            line(c,p.tone?"#ff9a11":"#fffdc9",.012+p.size*.004,-d,cross,-d-.75*p.mag,cross*1.04)
        }
        c.globalAlpha=1
        stamp(c,fire,.12,0,1.62)
        c.rotate(s*3)
        c.drawImage(rock,-1.05,-1.05,2.1,2.1)
        c.restore()
    }

    function shock(c,t,x,y,scale) {
        c.save()
        c.translate(x,y)
        c.scale(scale,scale*.55)
        for(let i=0;i<2;i++) {
            const k=t-i*.13
            if(k<=0||k>1.48) continue
            const r=76+594*Math.sqrt(k)
            c.globalAlpha=limit(1-k/1.48)
            const wave=c.createRadialGradient(0,0,r*.7,0,0,r)
            wave.addColorStop(0,"#ffb33f00")
            wave.addColorStop(.8,"#ffe2ad39")
            wave.addColorStop(1,"#ffffe1ca")
            c.beginPath()
            c.arc(0,0,r,0,tau)
            c.fillStyle=wave
            c.fill()
            c.lineWidth=4
            c.strokeStyle="#fffdea"
            c.stroke()
        }
        const radius=110+275*(1-Math.exp(-t*1.9))
        for (const p of sparks.slice(0,105)){
            const r=radius*(.79+p.mag*.32)
            stamp(c,ash,r*Math.cos(p.angle),r*Math.sin(p.angle),25+34*p.phase+21*t,limit(1-t/2)*.94)
        }
        c.restore()
    }

    function blast(c,t,x,y,z) {
        shock(c,t,x,y,z)
        c.save()
        c.translate(x,y)
        c.scale(z,z)
        const surge=limit(t*6+.5)
        stamp(c,light,0,-70,470*surge,limit(1.5-t))
        // Rolling smoke rises and drifts away from the centre, revealing the crater.
        for(let i=0;i<116;i++) {
            const p=sparks[i]
            const life=t-p.phase*.74
            if(life<0) continue
            const dx=Math.cos(p.angle)*(45+105*p.phase)*surge-life*69
            const dy=-55-(80+140*p.mag)*Math.sqrt(life)-41*Math.sin(p.angle)
            const radius=35+47*p.phase+37*Math.sqrt(life)
            stamp(c,smoke,dx,dy,radius,limit(1.35-life*.42))
            stamp(c,fire,dx,dy+15,radius*.95,limit(1.65-1.58*life))
        }
        for(let i=0;i<70;i++) {
            const p=sparks[i]
            const life=(p.phase+t*1.73)%1
            const radius=94*surge*(1-life*.61)*limit(1.25-t*.65)
            stamp(c,fire,Math.cos(p.angle)*95*p.mag,-5-life*129,radius,limit(1.6-t*.84))
        }
        // Persist small fires at the rim after the initial fireball.
        for(let i=0;i<28;i++) {
            const p=sparks[i], x=Math.cos(p.angle)*(99+29*p.mag), y=Math.sin(p.angle)*(49+19*p.mag)
            const life=(p.phase+t*1.6)%1
            stamp(c,smoke,x-life*38,y-life*64,10+life*22,.69*(1-life))
            c.save()
            c.translate(x-life*12,y-life*37)
            c.scale(.69,1.55)
            stamp(c,fire,0,0,4+p.size+6*(1-life),1-life)
            c.restore()
        }
        for (const p of sparks) {
            const life=t-.19*p.phase
            if(life<=0) continue
            const u=Math.cos(p.angle)*p.velocity
            const v=Math.sin(p.angle)*p.velocity*.53-p.up
            const x=u*life, y=v*life+343*life*life-53
            if(y>0 && life>p.up/343) continue
            const tail=.052*(1-life*.2)
            const w=p.size*(1-.22*life)
            if(p.tone) {
                line(c,"#ff5b08a8",w*.94,x,y,x-u*tail,y-(v+686*life)*tail)
                line(c,"#fffaac",w*.43,x,y,x-u*tail*.6,y-(v+686*life)*tail*.6)
            } else {
                c.save()
                c.translate(x,y)
                c.rotate(life*p.spin)
                poly(c,"#34293b",[[-w,-w],[w,-.4*w],[w,w],[-w,.7*w]])
                poly(c,"#eb6531",[[-w,-w],[w,-.4*w],[w,w]])
                c.restore()
            }
        }
        c.restore()
        if (t<.23) {
            c.fillStyle="rgba(255,248,199,"+(.93*(1-t/.23))+")"
            c.fillRect(0,0,1280,720)
        }
    }

    function sky(c,t,focus) {
        if (t < -2) return
        const x=focus.x+cx*focus.z, y=focus.y+cy*focus.z
        const k=limit((t+2)*1.2)*(.51-.3*limit(t/2.9))
        c.fillStyle="rgba(35,16,46,"+k+")"
        c.fillRect(0,0,1280,720)
        if(t<0) approach(c,t,x,y)
        else blast(c,t,x,y,focus.z)
    }
    return { ground, sky }
}
