import { project, surface } from "./city-map.js"

export const paint = ["#fff8df", "#ff5035", "#28c9ff", "#ffcd21", "#8658e9", "#ebfbff", "#ff3264", "#1ceebc"]

// Cache each pose at street-view resolution. A sprite's origin is the road contact point.
export function sprite(vehicle, color, axis, dir) {
    const c = surface(40, 28, vehicle ? 7 : 4)
    c.translate(20, 14)
    function poly(fill, ...points) {
        c.beginPath()
        for (const [x,y] of points) c.lineTo(x,y)
        c.closePath()
        c.fillStyle=fill
        c.fill()
    }
    function disc(fill, x, y, w, h) {
        c.fillStyle=fill
        c.beginPath()
        c.ellipse(x,y,w,h,0,0,Math.PI*2)
        c.fill()
    }
    if (axis) c.scale(-1,1)
    if (!vehicle) {
        disc("#0a214f67",1,0,2.1,.64)
        poly("#102944",[-1,-2.6],[.88,-2.6],[1.1,0],[.27,0],[0,-1.6],[-.25,0],[-.96,0])
        poly(color,[-1.35,-3.9],[-.48,-4.5],[1.05,-4],[.92,-1.95],[-.87,-1.95])
        poly("#083e5569",[-1.35,-3.9],[-.57,-3.7],[-.45,-1.95],[-.87,-1.95])
        disc("#ffbe8a",.15,-4.66,.91,1)
        disc(dir>0?"#243451":"#7c4140",-.05,-5.06,1,.71)
        disc("#ffbe8a",1.16,-2.53,.28,.5)
        return c.canvas
    }
    // Vehicle body and glass use the same axonometric projection as buildings.
    function panel(fill,...points) { poly(fill,...points.map(p=>project(...p))) }
    function line(stroke,width,...points) {
        c.beginPath()
        for(const p of points) c.lineTo(...project(...p))
        c.strokeStyle=stroke
        c.lineWidth=width
        c.stroke()
    }
    const sedan=color!==paint[5] && color!==paint[7]
    const taxi=color===paint[3]
    const h=sedan?5.4:6.25
    const rear=sedan?-4.4:-6.15, front=2.2
    const a=dir===1?rear:-front, b=dir===1?front:-rear
    panel("#0c183b9a",[-8.5,-3.5,0],[10,-3.5,0],[10,5,0],[-8.5,5,0])
    panel("#0d1931",[-7.7,3.45,.65],[7.8,3.45,.65],[7.8,3.45,2.7],[-7.7,3.45,2.7])
    panel(color,[-7.8,3.6,1.1],[7.8,3.6,1.1],[7.8,3.6,3.2],[-7.8,3.6,3.2])
    panel("#0a215738",[-7.8,3.6,1.1],[7.8,3.6,1.1],[7.8,3.6,3.2],[-7.8,3.6,3.2])
    panel(color,[7.8,-3.6,.85],[7.8,3.6,.85],[7.8,3.6,3.2],[7.8,-3.6,3.2])
    panel("#14234e69",[7.8,-3.6,.85],[7.8,3.6,.85],[7.8,3.6,3.2],[7.8,-3.6,3.2])
    panel(color,[-7.8,-3.6,3.2],[7.8,-3.6,3.2],[7.8,3.6,3.2],[-7.8,3.6,3.2])
    line("#fffadfc9",.24,[-7.8,3.6,3.2],[7.8,3.6,3.2],[7.8,-3.6,3.2])
    line("#11243d9a",.14,[0,3.61,1.2],[0,3.61,3.15])
    for(const x of [-4.9,4.9]) {
        c.save()
        c.transform(1,.49,0,1,...project(x,3.65,1.18))
        disc("#0b182e",0,0,1.55,1.44)
        disc("#bbd2e4",0,.05,.9,.9)
        disc("#223952",0,.1,.51,.51)
        disc("#f6fcff",-.14,-.3,.25,.23)
        c.restore()
    }
    for(const side of [-1,1]) {
        const y=side*2.58
        line("#101c39",.86,[7.9,y-.82,2.42],[7.9,y+.82,2.42])
        line(dir>0?"#fffeab":"#ff2442",.58,[7.9,y-.76,2.48],[7.9,y+.76,2.48])
        if(dir>0) panel("#ffec9e25",[8,y-.72,1.82],[8,y+.72,1.82],[14,y+1.65,0],[14,y-1.65,0])
    }
    line("#142638",.48,[7.9,-3.35,1.26],[7.9,3.35,1.26])
    line("#d5e6f2",.45,[8,-.79,1.82],[8,.79,1.82])
    panel("#143557",[a-1.55,3.22,3.22],[b+2,3.22,3.22],[b,2.75,h],[a,2.75,h])
    panel("#25799d",[b+2,3.22,3.22],[b+2,-3.22,3.22],[b,-2.75,h],[b,2.75,h])
    panel("#78e6f383",[b,2.15,h],[b,.7,h],[b+2,-1.1,3.22],[b+2,.28,3.22])
    line(color,.35,[-.8,3.22,3.22],[-.8,2.77,h])
    line("#95f8ff",.22,[a-.8,3.22,3.75],[-1.46,3.22,3.75])
    line("#78dbf9",.26,[.4,3.22,3.65],[b+.74,3.22,3.65])
    panel(color,[a,-2.85,h],[b,-2.85,h],[b,2.85,h],[a,2.85,h])
    line("#fff9dda9",.32,[a,2.85,h],[b,2.85,h],[b,-2.85,h])
    if(taxi) {
        panel("#19324b",[-2,-1.8,h+.3],[-.3,-1.8,h+.3],[-.3,1.8,h+.3],[-2,1.8,h+.3])
        line("#fffa9a",.76,[-1,-1,h+.72],[-1,1,h+.72])
    }
    return c.canvas
}

export function waterfront(c) {
    c.save()
    c.transform(1,.49,-1,.49,0,0)
    c.translate(0,-144)
    c.fillStyle="#46566d"
    c.fillRect(-404,-11,808,22)
    for(const edge of [-1,1]) {
        c.fillStyle="#d3dfda"
        c.fillRect(-404,edge*10.2,808,.38)
        c.fillStyle="#34465c"
        c.fillRect(-404,edge*4.95,808,.91)
    }
    for(let i=-2;i<=2;i++){
        const x=i*144
        c.fillStyle="#f7d493"
        for(let j=2;j<11;j++) c.fillRect(x+12*j,-.36,6,.72)
        for(const dir of [-1,1]){
            c.save()
            c.translate(x,0)
            c.scale(dir,dir)
            c.fillStyle="#eef6ef"
            for(let j=-9;j<=9;j+=3) c.fillRect(12,j-1,4,1.85)
            c.fillRect(18,-10,.7,9)
            c.fillStyle="#cbd6d8"
            c.fillRect(23,-5.7,8,1.25)
            c.beginPath()
            c.moveTo(21,-5.1)
            c.lineTo(25,-7.42)
            c.lineTo(25,-2.78)
            c.fill()
            c.restore()
        }
    }
    c.restore()
}
