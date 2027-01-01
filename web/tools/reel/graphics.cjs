// Composition in the browser. Timings are from benchmarks/showcase.
module.exports = ({bench, build, demoHost}) => {
    const out = document.createElement("canvas")
    out.width=1280;out.height=720
    const g = out.getContext("2d", {alpha:false})
    const mint="#67f6c5", ink="#101426", red="#ff5168", white="#fff", soft="#b3bed5"
    const grad = g.createLinearGradient(0,280,0,720)
    grad.addColorStop(0,"#0c0b1e00")
    grad.addColorStop(1,"#0c0b1ef7")
    const ease = t => 1 - (1 - Math.min(1, Math.max(0,t))) ** 3
    function rect(x,y,w,h,fill,r=0) {
        g.fillStyle=fill
        g.beginPath()
        g.roundRect(x,y,w,h,r)
        g.fill()
    }
    function label(str,x,y,size,color=white,weight=700,font="Arial",align="left") {
        g.font=weight+" "+size+"px "+font
        g.textAlign=align
        g.fillStyle=color
        g.fillText(str,x,y)
        return g.measureText(str).width
    }
    function icon(x,y,size) {
        g.save()
        g.translate(x,y);g.scale(size/32,size/32)
        g.fillStyle=red
        g.fill(new Path2D("M13 0C10 5 0 13 0 20a13 12 0 1 0 26 0C26 13 16 5 13 0Z"))
        g.strokeStyle=white
        g.lineCap="round"
        g.lineWidth=2.5
        g.stroke(new Path2D("M7 18Q5 26 14 26"))
        g.restore()
    }
    function float(t,duration,draw,delay=.34){
        g.save()
        const p=ease(t/delay)*ease((duration-t)/.34)
        g.globalAlpha*=p
        g.translate(0,32*(1-p))
        draw()
        g.restore()
    }
    function topicIcon(index,x,y,color,t) {
        g.save()
        g.translate(x,y)
        g.lineWidth=4
        g.lineCap="round"
        g.lineJoin="round"
        g.strokeStyle=color
        function stroke(d) { g.stroke(new Path2D(d)) }
        if(index===0) {
            g.beginPath()
            g.arc(0,5,22,Math.PI*.87,Math.PI*2.13)
            g.stroke()
            const angle=-2.78+ease(t/.95)*2.22+.06*Math.sin(t*5)
            g.beginPath()
            g.moveTo(0,5)
            g.lineTo(15*Math.cos(angle),5+15*Math.sin(angle))
            g.stroke()
            rect(-4,1,8,8,color,4)
        } else if(index===1) {
            for (let j=0;j<3;j++) {
                const k=1-ease((t-j*.10)/.55)
                g.save()
                g.translate(0,12-j*12-9*k)
                stroke("M-21 -4 L-21 3 C-21 14 21 14 21 3 L21 -4")
                if(j===2) {
                    g.beginPath()
                    g.ellipse(0,-4,21,7,0,0,Math.PI*2)
                    g.stroke()
                }
                g.restore()
            }
        } else if(index===2) {
            g.beginPath()
            g.roundRect(-24,-19,48,39,6)
            g.stroke()
            stroke("M-24 -9 H24 M-16 -14 h1 M-9 -14 h1")
            g.lineWidth=3
            stroke("M-10 0 L-16 5 L-10 10 M10 0 L16 5 L10 10 M3 -2 L-3 12")
        } else {
            stroke("M-13 9 C-26 9 -27 -11 -14 -12 C-8 -27 12 -24 15 -10 C30 -8 26 9 14 9")
            g.translate(0,3*Math.sin(5*t))
            stroke("M0 -5 V19 M-9 11 L0 20 L9 11")
        }
        g.restore()
    }
    function overview(t) {
        const shadow=g.createLinearGradient(0,215,0,720)
        shadow.addColorStop(0,"#0b0e2000")
        shadow.addColorStop(.33,"#0b0e20e8")
        shadow.addColorStop(1,"#0b0e20ff")
        rect(0,215,1280,505,shadow)
        float(t+.25,4.75,()=>{
            icon(66,304,38)
            label("HEMOGLOBIN ENGINE",111,335,25,white,700,"monospace")
            const headline=label("100,000 birds.",61,418,76)
            label("Edit their flight live.",82+headline,418,70,mint)
            label("Blood vs. JS, bitECS & Bevy ECS",63,477,39,white,600)
            const topics=[
                ["Runtime","performance",mint],
                ["Build time","& cache","#ffbe76"],
                ["Browser","WASM compiler","#bda5ff"],
                ["Online","mod loading","#77dfff"],
            ]
            topics.forEach(([title,detail,color],i)=>{
                const x=63+i*294
                g.save()
                const progress=ease((t+.17-i*.065)/.45)
                g.translate(0,14*(1-progress))
                rect(x,511,272,2,"#45465d")
                rect(x,511,Math.max(1,272*progress),3,color)
                topicIcon(i,x+26,565,color,t)
                label(title,x,619,32,white)
                label(detail,x,660,32,color)
                g.restore()
            })
        })
    }
    function flightLabel(t, duration, boosted) {
        float(t,duration,()=>{
            const colour=boosted?"#ffca77":mint
            rect(52,538,504,127,"#0c1225f4",19)
            const w=label("Flight speed",78,598,51)
            label(boosted?"20×":"1×",97+w,598,55,colour,800)
            label(boosted?"100,000 birds   /   live edit":"100,000 birds   /   original",80,642,29,colour,600)
        })
    }
    function code(line,x,y,size=23) {
        const tokens = line.split(/(@derive\(System\)|\b(?:pub|fn|mut|Query|Mut|Transform|LinearVelocity|dt|f32|fly)\b|(?:1|20)\.0|=>|\+=)/)
        for(const part of tokens){
            let color="#ebf2ff"
            if (part.startsWith("@")) color="#feca7c"
            if (/^(pub|fn|mut|=>|\+=)$/.test(part)) color="#ff879f"
            if (/^(Mut|Query|Transform|LinearVelocity|f32)$/.test(part)) color="#7fdfeb"
            if (/^(fly|dt)$/.test(part)) color=mint
            if (/^(?:1|20)\.0$/.test(part)) {
                rect(x-3,y-size,part.length*size*.605+8,size*1.33,"#fedf83",6)
                color=ink
            }
            x+=label(part,x,y,size,color,500,"monospace")
        }
    }
    function editor(t,demo) {
        const ready=t>=3.5
        const changed=t>=2.72
        rect(48,42,834,629,"#0b1022f8",26)
        icon(78,66,32)
        label("fly.blood",120,91,24)
        label("BLOOD ECS   /   WASM",838,90,18,mint,700,"monospace","right")
        label('import { loadCompiler } from "hemoglobin-engine/compiler"',80,132,21,"#85e4fd",500,"monospace")
        label('const cc = await loadCompiler()',80,161,21,"#85e4fd",500,"monospace")
        rect(76,181,773,1,"#374159")
        const src=(changed?demo.fastSource:demo.source).split("\n")
        for (let i=0;i<src.length;i++){
            const y=216+i*32
            label(String(i+1),107,y,18,"#73829b",500,"monospace","right")
            code(src[i],129,y)
        }
        rect(76,566,773,1,"#2c344c")
        rect(77,588,234,57,ready?"#233e3e":mint,12)
        label(ready?"✓  Running":"Compile & run",194,625,25,ready?mint:ink,700,"Arial","center")
        label(ready?"20× flight speed":"cc.compile(source)",338,625,25,"#e0e5f3")
        rect(912,487,321,181,"#0b1022f3",24)
        label("ES MODULE VIA CDN",934,531,23,mint,700,"monospace")
        label(ready?"Recompiled":"Compile Blood",934,581,36)
        label("in the browser",934,624,35)
        // Magnify the actual edited line, keeping both the pointer and the
        // highlight anchored to the multiplier as its length changes.
        const row=src.findIndex(line=>line.includes("p.translation.x"))
        const line=src[row].trim()
        const zoom=ease((t-1.14)/.38)*ease((4.49-t)/.28)
        const mix=(a,b)=>a+(b-a)*zoom
        const size=mix(23,49)
        const left=mix(129+(src[row].length-line.length)*23*.602,111)
        const baseline=mix(216+row*32,426)
        if(zoom>0) {
            g.save()
            g.globalAlpha*=zoom
            rect(mix(80,54),mix(366,278),mix(740,1172),mix(70,200),"#263450",22)
            rect(mix(81,56),mix(367,280),mix(738,1168),mix(68,196),"#10192b",20)
            label("FLIGHT SPEED",111,340,28,mint,700,"monospace")
            label(changed?"1.0 → 20.0":"fly.blood",1162,340,30,changed?"#fedf83":soft,700,"monospace","right")
            code(line,left,baseline,size)
            g.restore()
        }
        if(t>1.55 && t<3.94){
            const p=ease((t-2.86)/.6)
            const x=left+(line.lastIndexOf(" ")+2.34)*size*.602
            g.save()
            g.translate(x+(222-x)*p+98*(1-ease((t-1.55)/.6)),baseline+8+(611-baseline)*p)
            g.fillStyle="#fff";g.strokeStyle="#151a2c";g.lineWidth=2.5
            const cursor=new Path2D("M0 0L27 22L16 23L22 36L16 39L10 26L0 33Z")
            g.fill(cursor);g.stroke(cursor);g.restore()
        }
    }
    function metrics(t) {
        rect(54,44,1172,632,"#0d1224f7",28)
        label("CHROMIUM 156   /   RELEASE WASM + WARM JS   /   MEDIAN STEP",105,103,26,mint,700,"monospace")
        label("100K position updates · 1× · no rendering",102,173,51)
        const rows = [
            ["Blood","WASM · fixed group",bench.blood,mint],
            ["Bevy ECS","WASM · system",bench.bevy,"#a698ff"],
            ["bitECS","JS · query",bench.bitecs,"#71c7ff"],
            ["Plain JS","Float32Array",bench.js,"#ffbf70"]]
        for(const [i,[labelText,note,ms,color]] of rows.entries()){
            const y=227+89*i
            label(labelText,106,y+23,33,white)
            label(note,108,y+52,20,soft,500)
            rect(365,y+5,595,34,"#242d42",8)
            const length=595*ms/Math.max(bench.js,bench.blood,bench.bitecs,bench.bevy)*ease((t-.24-.07*i)/1.1)
            if(length>0)rect(365,y+5,length,34,color,8)
            label(ms.toFixed(3)+" ms",1170,y+35,36,color,700,"Arial","right")
        }
        rect(105,570,1068,1,"#36415a")
        label("5 runs × 20 batches   •   Lower is better",108,612,28,soft,600)
        if (!bench.runs.every(r=>r.framePixels===1280*720)) throw new Error("Missing render comparison")
        label("All 300,000 coordinates and all four final frames matched.",108,651,29,mint,700)
    }
    function native(t){
        rect(60,64,1160,592,"#0d1224f7",28)
        label("DEV   /   LINUX x64   /   4 vCPU   /   100K ENTITIES   /   NO RENDERING",108,121,23,mint,700,"monospace")
        label("Native builds · ECS movement benchmark",105,191,51)
        label("Hemoglobin",845,260,33,mint,700,"Arial","right")
        label("Bevy ECS",1155,260,33,white,700,"Arial","right")
        const a=build.hemoglobin,b=build.bevy
        const lines=[
            ["Clean dev build",a.clean_median,b.clean_median," s",2],
            ["Build cache",a.cache_median/1048576,b.cache_median/1048576," MiB",1],
            ["One-line rebuild",a.edit_median,b.edit_median," s",2]]
        lines.forEach(([title,hb,bevy,suffix,prec],i)=>{
            const y=282+87*i
            rect(106,y,1064,1,"#3d455f")
            g.save()
            g.globalAlpha*=ease((t-.08-i*.19)/.44)
            label(title,109,y+58,36,white,600)
            label(hb.toFixed(prec)+suffix,845,y+58,42,mint,700,"Arial","right")
            label(bevy.toFixed(prec)+suffix,1155,y+58,42,white,700,"Arial","right")
            g.restore()
        })
        label("Dev defaults · 3 clean builds, 15 edits · Executables excluded from cache",108,582,25,soft,500)
        const control=build.bevy_no_debug.cache_median/1048576
        label("Bevy ECS with debug info off   ·   "+control.toFixed(1)+" MiB cache (1 run)",108,624,29,"#ffca77")
    }
    function tag(text,sub,wid,y,t,duration,x=(1280-wid)/2,subSize=22) {
        float(t,duration,()=>{
            rect(x,y,wid,91,"#0b1022ef",18)
            label(text,x+wid/2,y+37,28,white,700,"Arial","center")
            label(sub,x+wid/2,y+70,subSize,mint,600,"Arial","center")
        })
    }
    function modReceipt(air,t) {
        const receipt=air.lastLoad
        if (!receipt) return
        float(t,4.45,()=>{
            rect(110,374,593,255,"#0a1225fa",17)
            rect(134,397,10,29,mint,4)
            label("RAPID PATCH",162,422,28,white,700,"monospace")
            label("HTTP "+receipt.status,669,422,28,mint,700,"monospace","right")
            label("GET "+receipt.file,136,479,33,"#97dffd",700,"monospace")
            rect(136,505,540,1,"#42516a")
            label("Blood → WASM",136,559,43)
            label(receipt.wasmBytes+" B",670,558,34,mint,700,"monospace","right")
            label("Compiled in this browser",136,600,30,mint,600)
        })
    }
    let name, demo, accelerated=false
    const canvas=document.querySelector("canvas")
    window.frame=async function(f, preview=false) {
        const t=f/24
        const next=t<20.5?"birds":t<33?"voxel":t<41?"city":t<56?"colony":"birds"
        const local=t-(t<20.5?0:t<33?20.5:t<41?33:t<56?41:56)
        if(name!==next) {
            demo?.dispose()
            name=next
            demo=await (await scene(name)).createScene(canvas,{capture:true})
        }
        if(name==="birds" && t>=10 && t<20.5 && !accelerated) {
            demo.replace(demo.fastSource)
            accelerated=true
        }
        await demo.render(local)
        g.drawImage(canvas,0,0)
        if(t<4.5) overview(t)
        else if(t<6.5) flightLabel(t-4.5,2,false)
        else if(t<11) float(t-6.5,4.5,()=>editor(t-6.5,demo))
        else if(t<14.25) flightLabel(t-11,3.25,true)
        else if(t<20.5) float(t-14.25,6.25,()=>metrics(t-14.25))
        else if(t>=26.5 && t<33) float(t-26.5,6.5,()=>native(t-26.5))
        else if(name==="city") {
            tag("10,000 simulated residents","8,280 pedestrians  +  1,720 drivers",502,67,local-.1,3.35)
            tag("Traffic cleared.","Road also cleared.",350,67,local-5.83,2.2,44,30)
        } else if(name==="colony") {
            modReceipt(demo.air,local-8.7)
            tag("“Just open a window.”","686 air cells  /  8 crew",378,306,local-.25,3.2,189)
        } else if (t>=56) {
            rect(0,280,1280,440,grad)
            float(local,6,()=>{
                icon(76,382,80)
                label("Hemoglobin Engine",172,449,84)
                label("Load via CDN. Compile Blood in your browser.",76,514,44)
                rect(76,562,412,86,mint,18)
                label("Try the live demo ↓",282,619,40,ink,700,"Arial","center")
                if (demoHost) label(demoHost,515,618,31,white,600)
            })
        }
        for (const cut of [20.5,33,41,56]) {
            if(Math.abs(t-cut)<.125) {
                g.save()
                g.globalAlpha=.35*(1-Math.abs(t-cut)/.125)
                rect(0,0,1280,720,white)
                g.restore()
            }
        }
        return out.toDataURL("image/jpeg",.962).split(",")[1]
    }
}
