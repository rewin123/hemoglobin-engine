import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { atmosphere, breach, doors, gate, mods, width } from "../examples/showcase/atmosphere.js"

function local(t) {
    return t.mock.method(globalThis, "fetch", async url => new Response(await readFile(url)))
}

function step(model, times, people = []) {
    for (let i=0;i<times;i++) model.step(people)
}

test("closed-loop diffusion conserves each gas and a sealed gate isolates the breach", async t => {
    local(t)
    const a = await atmosphere()
    t.after(() => a.dispose())
    assert.equal(a.tiles.length,686)
    const total = k => a.tiles.reduce((sum,i) => sum+a.air[a.row[i]*4+k],0)
    await a.load(2)
    a.toggle(doors[3])
    const original = total(0)
    a.air[a.row[breach]*4] = 4
    step(a,90)
    assert.ok(Math.abs(total(0)-(original-17)) < .02)
    assert.ok(Math.abs(total(1)-80*a.tiles.length) < .02)
    assert.ok(a.pressure[breach] > 90)
    a.toggle(gate[0])
    a.puncture(true)
    const west = a.pressure[breach-13]
    step(a,400)
    assert.ok(a.pressure[breach]<20)
    assert.ok(Math.abs(a.pressure[breach-13]-west)<.25)
    assert.equal(a.pressure[4*width+36],101)
    a.toggle(doors[3])
    step(a,180)
    assert.ok(a.pressure[4*width+36]<100)
    assert.ok(a.air.every(v=>v>=0 && Number.isFinite(v)))
})

test("crew consumes oxygen, emergency code seals the hull in place, invalid mods leave it intact", async t => {
    const stub = local(t)
    const a = await atmosphere()
    t.after(() => a.dispose())
    const before = a.air
    step(a,60,[{x:3,y:4}])
    const i=a.row[4*width+3]*4
    assert.ok(a.air[i+2]>0)
    assert.ok(a.air[i]<21)
    a.puncture(true)
    step(a,360)
    assert.ok(a.pressure[breach]<20)
    await a.load(1)
    assert.equal(a.mod,1)
    assert.equal(a.air,before)
    assert.ok(a.pressure[breach]<20)
    stub.mock.mockImplementation(async()=>new Response("not valid syntax"))
    await assert.rejects(a.load(2),SyntaxError)
    assert.equal(a.mod,1)
    step(a,360)
    assert.equal(a.leaking,false)
    assert.ok(a.pressure[breach]>100)
})

test("only a successfully installed HTTP mod updates the download and compilation receipt", async t => {
    const stub = local(t)
    const a = await atmosphere()
    t.after(() => a.dispose())
    const original = mods[1].url
    t.after(() => { mods[1].url = original })
    await a.load(1)
    assert.equal(a.lastLoad, undefined)
    mods[1].url = new URL("https://demo.example/mods/rapid-patch.blood.txt")
    const body = await readFile(original)
    stub.mock.mockImplementation(async () => new Response(body))
    await a.load(1)
    const receipt = a.lastLoad
    assert.equal(receipt.status, 200)
    assert.equal(receipt.file, "rapid-patch.blood.txt")
    assert.ok(receipt.wasmBytes > 8)
    stub.mock.mockImplementation(async () => new Response("", { status: 404 }))
    await assert.rejects(a.load(1), /download failed/)
    assert.equal(a.lastLoad, receipt)
    stub.mock.mockImplementation(async () => new Response("bad syntax"))
    await assert.rejects(a.load(1), SyntaxError)
    assert.equal(a.lastLoad, receipt)
    await a.load(0)
    assert.equal(a.lastLoad, undefined)
})
