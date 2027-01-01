import { atlas } from "./voxel-land.js"

const header = `#version 300 es
precision highp float;
uniform mat3 view;
uniform vec3 eye;
uniform float clock;
const float focal = 676.;
const vec3 horizon=vec3(.89,.957,.967);
const vec3 sky=vec3(.164,.57,.92);
const vec3 sunlight=vec3(.417,.362,.86);
`

// Camera basis is orthonormal. Its transpose is the world transform for sky rays.
const skyVertex =
    header +
    `
out vec3 ray;
void main(){
    vec2 p=gl_VertexID==0?vec2(-1.,-1.):gl_VertexID==1?vec2(3.,-1.):vec2(-1.,3.);
    ray=transpose(view)*vec3(p*vec2(640.,360.),focal);
    gl_Position=vec4(p,0.,1.);
}`
const skyPixel =
    header +
    `
in vec3 ray;
out vec4 outColor;
void main(){
    vec3 d=normalize(ray);
    vec3 col=mix(horizon,sky,pow(smoothstep(-.07,.52,d.y),.51));
    float angle=max(dot(d,normalize(sunlight)),0.);
    col+=vec3(.31,.22,.09)*pow(angle,11.)+vec3(.65,.41,.13)*pow(angle,140.);
    vec3 q=abs(d-normalize(sunlight));
    if(max(q.x,q.y)<.043)col=vec3(1.,1.,.91);
    outColor=vec4(col,1.);
}`

const vertex =
    header +
    `
layout(location=0) in vec3 pos;
layout(location=1) in vec2 st;
layout(location=2) in float tile;
layout(location=3) in float shade;
uniform bool hand;
out vec2 tex;
out float light;
out vec3 delta;
flat out int material;
void main(){
    vec3 here=pos;
    if(tile==29.)here.x+=clock*.25;
    if(tile>=15.&&tile<=18.)here.x+=sin(clock*1.94+pos.z+pos.x)*.046*(1.-st.y);
    delta=here-eye;
    vec3 p=hand?pos:view*delta;
    gl_Position=vec4(p.xy*vec2(focal/640.,focal/360.),hand?p.z-4.:p.z*1.0006-.1,p.z);
    tex=st;
    light=shade;
    material=int(tile);
}`

const pixel =
    header +
    `
uniform sampler2D sheet;
uniform bool hand;
in vec2 tex;
in float light;
in vec3 delta;
flat in int material;
out vec4 outColor;
void main(){
    ivec2 at=ivec2(clamp(tex*16.,0.,15.));
    vec4 color=texelFetch(sheet,at+ivec2(material*16,0),0);
    if(color.a<.5)discard;
    vec3 source=color.rgb;
    float dist=length(delta);
    vec3 c=source*light+vec3(-.018,.008,.094)*max(0.,1.08-light);
    if(material==4&&source.g>.76)c+=vec3(.03,.23,.19);
    if(material==8){
        vec2 pos=floor((delta.xz+eye.xz)*vec2(3.,9.));
        float shape=sin(pos.y*72.1+clock*2.5+pos.x*6.02)+cos(pos.x*2.+pos.y*.6+clock);
        c=mix(vec3(.018,.28,.62),vec3(.14,.92,.89),smoothstep(.1,1.3,light)*(.77+.23*cos(pos.y*.07)));
        c+=vec3(.015,.04,.06)*shape;
        c+=vec3(.57,.67,.61)*smoothstep(1.86,1.99,shape);
    }
    if(material==29)c=mix(vec3(.67,.81,.95),vec3(1.,.99,.93),smoothstep(.48,1.02,light));
    if(!hand) {
        float fog=material==29?smoothstep(24.,118.,dist)*.76:.79*smoothstep(7.,60.,dist);
        c=mix(c,mix(horizon,vec3(.45,.78,.98),.39),fog);
    }
    outColor=vec4(c,1.);
}`

export function renderer() {
    const display = document.createElement("canvas")
    display.width = 1280
    display.height = 720
    const gl = display.getContext("webgl2", { alpha: false, antialias: false })
    if (!gl) throw Error("Cloud Quarry needs WebGL 2. Enable graphics acceleration to play.")
    function program(v, f) {
        const result = gl.createProgram()
        for (const [stage, src] of [
            [gl.VERTEX_SHADER, v],
            [gl.FRAGMENT_SHADER, f],
        ]) {
            const shader = gl.createShader(stage)
            gl.shaderSource(shader, src)
            gl.compileShader(shader)
            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
            gl.attachShader(result, shader)
            gl.deleteShader(shader)
        }
        gl.linkProgram(result)
        if (!gl.getProgramParameter(result, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(result))
        const uniform = (key) => gl.getUniformLocation(result, key)
        return { result, view: uniform("view"), eye: uniform("eye"), clock: uniform("clock"), hand: uniform("hand") }
    }
    const sky = program(skyVertex, skyPixel),
        cube = program(vertex, pixel)
    const sheet = atlas()
    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    const background = gl.createBuffer(),
        stream = gl.createBuffer()
    let count = 0
    function draw(buffer, n) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
        let at = 0
        for (let i = 0; i < 4; i++) {
            const width = [3, 2, 1, 1][i]
            gl.enableVertexAttribArray(i)
            gl.vertexAttribPointer(i, width, gl.FLOAT, false, 28, at)
            at += width * 4
        }
        gl.drawArrays(gl.TRIANGLES, 0, n / 7)
    }
    function upload(mesh) {
        gl.bindBuffer(gl.ARRAY_BUFFER, stream)
        gl.bufferData(gl.ARRAY_BUFFER, mesh.data.subarray(0, mesh.used), gl.DYNAMIC_DRAW)
        draw(stream, mesh.used)
    }
    return {
        sheet,
        scenery(mesh) {
            count = mesh.used
            gl.bindBuffer(gl.ARRAY_BUFFER, background)
            gl.bufferData(gl.ARRAY_BUFFER, mesh.data.subarray(0, count), gl.STATIC_DRAW)
        },
        paint(c, camera, time, items, tool) {
            const x = Math.sin(camera.yaw),
                z = Math.cos(camera.yaw)
            const u = Math.sin(camera.pitch),
                v = Math.cos(camera.pitch)
            const view = [z, -u * x, v * x, 0, v, u, -x, -u * z, v * z]
            gl.disable(gl.DEPTH_TEST)
            gl.useProgram(sky.result)
            gl.uniformMatrix3fv(sky.view, false, view)
            gl.drawArrays(gl.TRIANGLES, 0, 3)
            gl.enable(gl.DEPTH_TEST)
            gl.clear(gl.DEPTH_BUFFER_BIT)
            gl.useProgram(cube.result)
            gl.uniformMatrix3fv(cube.view, false, view)
            gl.uniform3f(cube.eye, camera.x, camera.y, camera.z)
            gl.uniform1f(cube.clock, time)
            gl.uniform1i(cube.hand, 0)
            draw(background, count)
            if (items.used) upload(items)
            // The tool uses a separate camera space and its own depth range.
            gl.clear(gl.DEPTH_BUFFER_BIT)
            gl.uniform1i(cube.hand, 1)
            upload(tool)
            c.drawImage(display, 0, 0)
        },
        dispose() {
            gl.deleteBuffer(background)
            gl.deleteBuffer(stream)
            gl.deleteTexture(texture)
            gl.deleteProgram(cube.result)
            gl.deleteProgram(sky.result)
            gl.getExtension("WEBGL_lose_context")?.loseContext()
        },
    }
}
