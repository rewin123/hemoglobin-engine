// Flight cycle of a barn swallow, viewed obliquely from above. Wing roots,
// wrists and primaries sweep out separate arcs. The outer feathers lag on
// each reversal and the elbow draws in during recovery.
const {sin, cos} = Math
function paths(colours) {
    return colours.map(([fill,d])=>[fill,new Path2D(d)])
}

const silhouette = paths([
    ["#191735","M-18 -1 Q-32 0 -55 -8 Q-45 -2 -37 1 Q-52 9 -62 12 Q-40 10 -19 5 Z"],
    ["#50709b","M-22 1 L-48 8 L-25 4 Z"],
    ["#222641","M-32 3 Q-21 -2 -7 -6 Q6 -10 15 -7 Q25 -15 31 -6 L39 -3 L31 0 Q27 6 19 7 Q5 12 -8 8 Z"],
    ["#eeb489","M-30 3 Q-2 2 11 -2 L24 3 Q17 13 0 9 Z"],
    ["#fff2cc","M-26 3 Q-2 3 9 0 Q9 6 18 7 Q9 11 -1 8 Z"],
    ["#252842","M8 -4 Q16 -1 23 3 L18 7 Q13 7 8 3 L-6 1 Z"],
    ["#b44842","M15 -4 Q23 1 31 -2 Q26 5 21 5 Q14 2 15 -4"],
    ["#ff9055","M24 0 L30 -2 Q26 3 22 4 Z"],
    ["#496d93","M-30 2 C-16 -3 6 -11 19 -8 Q3 -1 -5 1 Z"],
    ["#283e6a","M-25 2 Q-6 -5 16 -7 Q5 -3 -1 0 Z"],
    ["#1b1c3e","M10 -5 Q22 -15 30 -7 L32 -4 L25 -2 L15 -3 Z"],
    ["#507f9c","M15 -8 Q24 -14 29 -7 Q24 -10 15 -8 Z"],
    ["#f98551","M26 -9 Q30 -8 31 -6 L29 -4 Z"],
    ["#10152b","M28 -4 L39 -3 L29 -1 Z"],
    ["#ffcd84","M31 -5 L39 -3 L30 -3 Z"],
])

function drawWing(c,phase,bank,side) {
    // Orthographic projection. Positive bank exposes the far wing above the back.
    const fold = .5+.5*sin(phase)
    const elbow = .82*cos(phase)
    const wrist = 1.04*cos(phase-.51)
    const tip = 1.12*cos(phase-.88)
    const span = .64*side*cos(bank)
    const height = a=> span*cos(a)-.8*sin(a+side*bank)
    const along = a=> -.28*side*cos(a)
    const ux = 5 + 18*along(elbow)
    const uy = 18*height(elbow)
    const vx = ux+4-9*fold+15*along(wrist)
    const vy = uy+15*height(wrist)
    const tx = vx-25-12*fold+20*along(tip)
    const ty = vy+33*height(tip)
    const root = side*2
    function fill(color) {
        c.fillStyle=color
        c.fill()
    }
    // The long outer primaries trail the wrist. Their fans narrow on the upstroke.
    const colour = side<0 ? "#24264a" : "#1a1a38"
    c.beginPath()
    c.moveTo(6,root)
    c.quadraticCurveTo(ux+6,uy,vx+2,vy)
    c.quadraticCurveTo(vx-7,vy+(ty-vy)*.56,tx,ty)
    c.quadraticCurveTo(vx-24,vy+(ty-vy)*.42,vx-21,vy)
    c.quadraticCurveTo(ux-19,uy,-17,root)
    c.closePath()
    fill(colour)
    for(let i=0;i<6;i++){
        const f=i/6
        const x=tx-(1-f)*4-f*6
        const y=ty+(vy-ty)*.59*f
        c.beginPath()
        c.moveTo(vx-1-14*f,vy)
        c.quadraticCurveTo((x+vx)*.5+5-12*f,(vy+y)*.5,x,y)
        c.quadraticCurveTo((x+vx)*.5-8-9*f,(vy+y)*.5,vx-8-15*f,vy)
        fill(i%2 ? "#20203f" : "#2e3456")
    }
    c.beginPath()
    c.moveTo(5,root)
    c.quadraticCurveTo(ux+5,uy,vx+1,vy)
    c.lineTo((tx+vx)*.5+2,(vy+ty)*.5)
    c.lineTo(vx-13,vy)
    c.quadraticCurveTo(ux-10,uy,-17,root)
    fill(side===1 ? "#355481" : "#374169")
    c.beginPath()
    c.moveTo(6,root)
    c.quadraticCurveTo(ux+7,uy,vx+2,vy)
    c.lineTo(vx-4,vy)
    c.quadraticCurveTo(ux,uy,-12,root)
    fill(side===1 ? "#568cb0" : "#697498")
    c.beginPath()
    c.moveTo(6,root)
    c.quadraticCurveTo(ux+6,uy,vx+2,vy)
    c.lineTo(tx,ty)
    c.strokeStyle="#ffc281"
    c.lineWidth=.62
    c.stroke()
}

export function swallow(c,x,y,size,phase,bank,pitch) {
    c.save()
    c.translate(x,y+size*.034*cos(phase))
    c.rotate(pitch)
    c.scale(size/100,size/100)
    drawWing(c,phase,bank,-1)
    for(const [fill,path] of silhouette) {
        c.fillStyle=fill
        c.fill(path)
    }
    c.beginPath()
    c.arc(25,-5,1.9,0,2*Math.PI)
    c.fillStyle="#101022"
    c.fill()
    c.beginPath()
    c.arc(25.4,-5.5,.64,0,2*Math.PI)
    c.fillStyle="#fff8e5"
    c.fill()
    drawWing(c,phase,bank,1)
    c.restore()
}
