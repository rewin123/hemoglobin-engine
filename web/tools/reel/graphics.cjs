// Composition in the browser. Timings are from benchmarks/showcase.
module.exports = ({bench, build}) => {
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
    function code(line,x,y) {
        const tokens = line.split(/(@derive\(System\)|\b(?:pub|fn|mut|Query|Mut|Transform|LinearVelocity|dt|f32|fly)\b|[12]\.0|=>|\+=)/)
        for(const part of tokens){
            let color="#ebf2ff"
            if (part.startsWith("@")) color="#feca7c"
            if (/^(pub|fn|mut|=>|\+=)$/.test(part)) color="#ff879f"
            if (/^(Mut|Query|Transform|LinearVelocity|f32)$/.test(part)) color="#7fdfeb"
            if (/^(fly|dt)$/.test(part)) color=mint
            if (/^[12]\.0$/.test(part)) {
                rect(x-3,y-24,53,32,"#fedf83",6)
                color=ink
            }
            x+=label(part,x,y,23,color,500,"monospace")
        }
    }
    function editor(t,demo) {
        const ready=t>=4.72
        const changed=t>=3.98
        rect(48,42,834,629,"#0b1022f8",26)
        icon(78,66,32)
        label("fly.blood",120,91,24)
        label("BLOOD ECS   /   WASM",838,90,18,mint,700,"monospace","right")
        label('import { loadCompiler } from "hemoglobin-engine/compiler"',80,132,21,"#85e4fd",500,"monospace")
        label('const cc = await loadCompiler()',80,161,21,"#85e4fd",500,"monospace")
        rect(76,181,773,1,"#374159")
        const src=(changed?demo.source.replace("1.0","2.0"):demo.source).split("\n")
        for (let i=0;i<src.length;i++){
            const y=216+i*32
            label(String(i+1),107,y,18,"#73829b",500,"monospace","right")
            code(src[i],129,y)
        }
        rect(76,566,773,1,"#2c344c")
        rect(77,588,234,57,ready?"#233e3e":mint,12)
        label(ready?"✓  Running":"Compile & run",194,625,25,ready?mint:ink,700,"Arial","center")
        label(ready?"Same 100,000 birds":"cc.compile(source)",338,625,25,"#e0e5f3")
        if(t>3.24 && t<5.04){
            const p=ease((t-4.02)/.69)
            g.save()
            g.translate(627-355*p,398+202*p)
            g.fillStyle="#fff";g.strokeStyle="#151a2c";g.lineWidth=2
            const cursor=new Path2D("M0 0L27 22L16 23L22 36L16 39L10 26L0 33Z")
            g.fill(cursor);g.stroke(cursor);g.restore()
        }
        rect(912,487,321,181,"#0b1022f3",24)
        label("ES MODULE VIA CDN",940,531,20,mint,700,"monospace")
        label(ready?"Recompiled":"Compile Blood",940,581,36)
        label("in the browser",940,624,35)
    }
    function metrics(t) {
        rect(54,44,1172,632,"#0d1224f7",28)
        label("CHROMIUM 156    /    100,000 BIRDS    /    ORIGINAL SPEED",105,100,23,mint,700,"monospace")
        label("Time per movement step",102,166,56)
        label("LOWER IS BETTER",1174,163,21,soft,700,"monospace","right")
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
        label("5 fresh browser runs  •  20 timed batches each  •  median step  •  no rendering",108,609,23,soft,500)
        label("All 300,000 coordinates matched.",108,646,25,mint,700)
    }
    function native(t){
        rect(60,64,1160,592,"#0d1224f7",28)
        label("NATIVE   /   LINUX x64   /   4 vCPU",108,123,23,mint,700,"monospace")
        label("Building the same ECS task",105,192,57)
        label("Hemoglobin",845,260,29,mint,700,"Arial","right")
        label("Bevy ECS",1155,260,29,white,700,"Arial","right")
        const a=build.hemoglobin,b=build.bevy
        const lines=[
            ["Clean dev build",a.samples[0].seconds,b.samples[0].seconds," s",2],
            ["Build cache",a.samples[0].cache_bytes/1048576,b.samples[0].cache_bytes/1048576," MiB",1],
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
        label("Blood 0.0.28   •   bevy_ecs 0.20.1   •   offline movement benchmark",108,588,23,soft,500)
        label("One clean run. Cache excludes final executables. Five edits.",108,621,23,soft,500)
    }
    function tag(text,sub,wid,y,t,duration,x=(1280-wid)/2) {
        float(t,duration,()=>{
            rect(x,y,wid,91,"#0b1022ef",18)
            label(text,x+wid/2,y+37,28,white,700,"Arial","center")
            label(sub,x+wid/2,y+70,22,mint,600,"Arial","center")
        })
    }
    let name, demo
    const canvas=document.querySelector("canvas")
    window.frame=async function(f, preview=false) {
        const t=f/24
        const next=t<19?"birds":t<25?"voxel":t<33?"voxel":t<41?"city":t<55?"colony":"birds"
        const local=t-(t<19?0:t<33?19:t<41?33:t<55?41:55)
        if(name!==next) {
            demo?.dispose()
            name=next
            demo=await (await scene(name)).createScene(canvas,{capture:true})
        }
        if(f===210 || (preview && f===228))demo.replace(demo.source.replace("1.0","2.0"))
        await demo.render(name==="city"?local*1.32:name==="voxel"?local*1.24:local)
        g.drawImage(canvas,0,0)
        if(t<4) {
            rect(0,280,1280,440,grad)
            float(t+.22,4.22,()=>{
                icon(71,417,39)
                label("BROWSER BENCHMARK",120,447,24,white,700,"monospace")
                label("100,000 birds.",63,560,111)
                label("Blood   /   JavaScript   /   bitECS   /   Bevy ECS",72,628,42,mint,600)
            })
        } else if(t<11) float(t-4,7,()=>editor(t-4,demo))
        else if(t<19)float(t-11,8,()=>metrics(t-11))
        else if(t<25)tag("One parent, four blades","ChildOf → GlobalTransform",394,39,local,5.7,852)
        else if(t<33)float(t-25,8,()=>native(t-25))
        else if(t<41) {
            tag("10,000 simulated residents","8,280 pedestrians  +  1,720 drivers",502,67,local-.1,4.1)
            tag("I built them one bridge.","What could go wrong?",426,67,local-4.2,3.7)
        } else if(t<55) {
            tag("“Just open a window.”","686 air cells  /  8 crew",378,306,local-.7,4.76,189)
            tag("Mod loaded mid-flight","Blood → WASM  /  same air cells",392,306,local-8.78,4.88,177)
        } else {
            rect(0,280,1280,440,grad)
            float(local,6,()=>{
                icon(81,425,90)
                label("Hemoglobin Engine",182,502,90)
                label("Load via CDN. Compile Blood in your browser.",83,575,42,mint)
                label("github.com/rewin123/hemoglobin-engine",84,644,29,white,500,"monospace")
            })
        }
        for (const cut of [19,33,41,55]) {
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
