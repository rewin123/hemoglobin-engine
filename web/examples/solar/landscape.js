import * as T from "three"

// Color the sky and asphalt in display space for the graphic sunset palette.
const sky = `
varying vec2 uv0;
uniform float aspect;
float hash(vec2 p) { return fract(sin(dot(p,vec2(12.789,72.23)))*4375.86); }
float noise(float x) {
    float a=floor(x);
    return mix(hash(vec2(a,0.)),hash(vec2(a+1.,0.)),fract(x));
}
void main() {
    float y=uv0.y;
    vec2 p=vec2((uv0.x-.52)*aspect, y-.688);
    vec3 col=mix(vec3(1.,.51,.37), vec3(.82,.24,.46), smoothstep(.63,.82,y));
    col=mix(col,vec3(.255,.12,.43),smoothstep(.72,.975,y));
    col=mix(col,vec3(.086,.08,.24),smoothstep(.88,1.05,y));
    float glow=length(p);
    col+=vec3(.32,.23,.074)*exp(-5.*glow);
    vec2 tile=p*180.;
    col+=step(.985,hash(floor(tile)))*smoothstep(.83,1.,y)*max(0.,1.-length(fract(tile)-.5)*5.)*.9;
    float w=fract(p.y*85.);
    float cut=smoothstep(.03,.055,p.y)+smoothstep(.04,.07,w+p.y*-.03)*step(.30-p.y*1.6,w);
    vec3 sun=mix(vec3(1.,.68,.22),vec3(1.,1.,.79),smoothstep(-.075,.095,p.y));
    col=mix(col,sun,clamp(cut,0.,1.)*(1.-smoothstep(.118,.120,glow)));
    for(int i=0;i<14;i++){
        float f=float(i);
        float yy=.71+hash(vec2(f,8.))*.19;
        float xx=hash(vec2(f,5.))*1.6-.8;
        col+=vec3(.32,.2,.13)*max(0.,1.-abs(y-yy)*620.-abs(p.x-xx)*5.);
    }
    for(int i=0;i<3;i++){
        float n=float(i);
        float x=p.x*11.+n*26.;
        float height=.62-n*.023+noise(x)*.084+noise(x*5.)*.025+abs(p.x)*.13;
        height-=.052*exp(-abs(p.x)*10.);
        vec3 dist=mix(vec3(.94,.39,.39),vec3(.42,.18,.43),n*.42)+vec3(.1,.045,.02)*noise(x*10.);
        col=mix(col,dist,step(y,height));
    }
    gl_FragColor=vec4(col,1.);
}`

const road = `
varying vec3 pos;
uniform float distanceRun;
float stripe(float x, float halfWidth){
    float aa=max(.005,fwidth(x)*.6);
    return 1.-smoothstep(halfWidth-aa,halfWidth+aa,abs(x));
}
void main(){
    float x=abs(pos.x), z=-pos.z+distanceRun;
    float far=smoothstep(20.,155.,-pos.z);
    float dim=1.-smoothstep(12.,60.,-pos.z);
    vec3 col=vec3(.105,.105,.23)+.048*sin(37.*x+.8*z)*sin(21.*x)*.28*dim;
    float reflection=(.5+.5*sin(z*2.)*sin(z*1.3));
    col+=vec3(.34,.10,.12)*exp(-.51*x)*(.68+.35*reflection);
    col+=vec3(.045,.03,.074)*step(1.76,x);
    col-=vec3(.06)*stripe(mod(z,4.)-2.,.032)*dim;
    col+=vec3(.04,.032,.08)*stripe(mod(z,4.)-2.05,.015)*dim;
    col+=vec3(.48,.32,.5)*stripe(x-1.775,.025)*(.15+.73*step(3.,mod(z,5.)))*dim;
    col+=vec3(.13,.1,.13)*stripe(x-4.9,.023);
    col=mix(col,vec3(.108,.065,.185),step(5.15,x));
    col+=vec3(.94,.42,.3)*stripe(x-5.22,.044)*(.8+.2*sin(z*1.4));
    col+=vec3(.3,.86,1.)*stripe(x-5.73,.085);
    col+=vec3(.14,.41,.67)*exp(-abs(x-5.73)*4.);
    col+=vec3(.47,.35,.55)*stripe(x-5.46,.13)*step(.6,mod(z+.8*x,1.))*dim;
    col+=vec3(.04,.035,.08)*stripe(x-3.85,.22);
    gl_FragColor=vec4(mix(col,vec3(1.,.49,.47),far),1.);
}`

function block(parent, material, x, y, z, width, height, depth) {
    const mesh = new T.Mesh(cube, material)
    mesh.position.set(x, y, z)
    mesh.scale.set(width, height, depth)
    parent.add(mesh)
    return mesh
}
const cube = new T.BoxGeometry()
function basic(color) {
    return new T.MeshBasicMaterial({ color })
}

// One merged, faceted basalt outcrop. The canyon repeats beyond the fog.
function cliff(random, side, height, width) {
    const positions = [],
        colors = []
    const dark = new T.Color(0x261940),
        lit = new T.Color(0xcb4562),
        edge = new T.Color(0xff9b58)
    const rings = []
    for (const [level, radius] of [
        [-1.2, 1.35],
        [0.32, 1.05],
        [0.88, 0.84],
        [1, 0.68],
    ]) {
        const points = []
        for (let i = 0; i < 7; i++) {
            const a = (i * Math.PI * 2) / 7 + 0.25
            const r = radius * (0.91 + random() * 0.18) * width
            points.push([Math.cos(a) * r, level * height + random() * 0.72, Math.sin(a) * r * 1.18])
        }
        rings.push(points)
    }
    for (let row = 0; row < 3; row++)
        for (let i = 0; i < 7; i++) {
            const j = (i + 1) % 7,
                a = rings[row],
                b = rings[row + 1]
            const light = (1 - Math.sin(((i + 0.5) * Math.PI * 2) / 7 + 0.25)) * 0.5
            const hue = dark.clone().lerp(lit, light ** 3 * 0.79 + 0.02 * random())
            if (row === 2) hue.lerp(edge, light * 0.65)
            if (side > 0) hue.multiplyScalar(0.72)
            for (const point of [a[i], b[i], b[j], b[j], a[j], a[i]]) {
                positions.push(...point)
                colors.push(hue.r, hue.g, hue.b)
            }
        }
    const geo = new T.BufferGeometry()
    geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3))
    geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3))
    return new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }))
}

export function landscape(scene) {
    const aspect = { value: 1 },
        distanceRun = { value: 0 }
    const backdrop = new T.Mesh(
        new T.PlaneGeometry(2, 2),
        new T.ShaderMaterial({
            uniforms: { aspect },
            depthWrite: false,
            depthTest: false,
            vertexShader: "varying vec2 uv0; void main(){ uv0=uv; gl_Position=vec4(position.xy,1.,1.); }",
            fragmentShader: sky,
        }),
    )
    backdrop.frustumCulled = false
    backdrop.renderOrder = -10
    scene.add(backdrop)
    scene.fog = new T.Fog(0xf17e84, 6, 112)
    const path = new T.Mesh(
        new T.PlaneGeometry(12, 180).rotateX(-Math.PI / 2).translate(0, 0, -80),
        new T.ShaderMaterial({
            uniforms: { distanceRun },
            vertexShader:
                "varying vec3 pos; void main(){ pos=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
            fragmentShader: road,
        }),
    )
    scene.add(path)
    const asphalt = basic(0x19172e),
        pink = basic(0xff516c),
        white = basic(0xffedb5),
        violet = basic(0x574271)
    const sunlit = basic(0xff9365)
    let seed = 381
    function random() {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
        return seed / 4294967296
    }
    const landmarks = []
    for (const side of [-1, 1]) {
        block(scene, asphalt, side * 6, 0.13, -69, 0.33, 0.32, 157)
        block(scene, pink, side * 5.82, 0.255, -69, 0.045, 0.053, 157)
        for (let i = 0; i < 16; i++) {
            const layer = new T.Group()
            const rock = cliff(random, side, 4 + random() * 11, 3.2 + random() * 3.4)
            rock.position.set(side * (15 + random() * 7), -2, -1)
            layer.add(rock)
            const pillar = cliff(random, side, 2 + random() * 7, 1.5 + random() * 1.7)
            pillar.position.set(side * (11 + random() * 3), -2, 2)
            layer.add(pillar)
            block(layer, violet, side * 6.4, 0.48, 0, 0.24, 0.94, 1)
            block(layer, white, side * 6.4, 0.9, 0, 0.25, 0.13, 1.02)
            if (i % 3 === 0) {
                const tower = new T.Group()
                tower.position.set(side * 7.9, 0, 0)
                tower.rotation.z = -side * 0.22
                block(tower, asphalt, 0, 1.3, 0, 0.54, 7, 0.82)
                block(tower, pink, -side * 0.22, 2.4, 0.43, 0.115, 4.6, 0.1)
                block(tower, sunlit, 0, 4.69, 0.06, 0.57, 0.42, 0.95)
                for (let j = 0; j < 3; j++) block(tower, white, 0.05 * side, 3.8 - 0.27 * j, 0.44, 0.28, 0.11, 0.08)
                layer.add(tower)
            }
            scene.add(layer)
            landmarks.push([layer, i * 9 + (side > 0 ? 4 : 0)])
        }
    }
    return (distance, ratio) => {
        distanceRun.value = distance % 1000
        aspect.value = ratio
        for (const [object, phase] of landmarks) object.position.z = 12 - ((((phase - distance) % 144) + 144) % 144)
    }
}
