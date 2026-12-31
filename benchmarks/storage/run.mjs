// Single process at a time. Rotate the layout order between rounds.
import { execFileSync, spawnSync } from 'node:child_process'
import { writeFileSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { cpus, totalmem, release } from 'node:os'
import assert from 'node:assert/strict'

process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const layouts = ['Archetype', 'Sparse', 'Grouped', 'Bitset']
const scenes = {
  dense: 1_000_000, rare: 100_000, filter: 100_000, tags: 100_000,
  churn_100: 100_000, churn_500: 100_000, churn_1000: 100_000, churn_1500: 100_000,
  churn_2000: 100_000, churn_5000: 100_000, churn: 100_000,
  repack: 100_000, fragment: 100_000, fragment_query: 100_000, lifecycle: 100_000,
  serial: 1_000_000, parallel: 1_000_000, wasm: 100_000,
}
const rounds = 4, frames = 64, workers = 4
const version = cmd => execFileSync(cmd, ['--version'], {encoding: 'utf8'}).split('\n')[0]
const meta = {cpu: cpus()[0].model, ram: totalmem(), os: process.platform, release: release(),
  node: process.version, blood: version('blood'), clang: version(process.env.BLOOD_CC || 'clang'),
  rounds, frames, workers, warmup: 8}
execFileSync('blood', ['build', '--release', '--opt', '3'], {
  stdio: 'inherit', env: {...process.env, BLOOD_CPU: 'native'}
})
const web = process.argv.includes('--web')
let module
if (web) {
  meta.wasmClang = version(process.env.WASM_CC || 'clang')
  execFileSync('./build-web.sh', [], {stdio:'inherit',env:{...process.env,BLOOD_CC:process.env.WASM_CC || 'clang'}})
  module = new WebAssembly.Module(readFileSync('lab.wasm'))
}

function native(backend, scene, n) {
  const mac = process.platform === 'darwin'
  const args = ['./lab', String(backend), scene, String(n), String(frames)]
  const env = {...process.env, BLOOD_THREADS: String(workers)}
  const res = spawnSync(mac ? '/usr/bin/time' : args[0], mac ? ['-l', ...args] : args.slice(1), {env,encoding:'utf8'})
  assert.equal(res.status, 0, res.stderr || res.error?.message)
  const rss = res.stderr.match(/(\d+)\s+maximum resident set size/)
  const [header, ...lines] = res.stdout.trim().split('\n')
  const [checksum, tables, setupNs, setupAllocs, setupBytes] = header.split(',')
  const samples = lines.map(line => line.split(',').map(Number))
  assert.equal(samples.length, frames)
  for (const s of samples) assert(s.length === 3 && s.every(Number.isSafeInteger) && s[0] > 0)
  return {checksum, tables:+tables, setupNs:+setupNs, setupAllocs:+setupAllocs,
    setupBytes:+setupBytes, rss:rss ? +rss[1] : null, samples}
}

function wasm(backend,n) {
  const e = new WebAssembly.Instance(module).exports
  e.__wasm_call_ctors?.()
  const h = e.start(backend, n)
  assert(h !== 0n)
  const bytes = n * 8, ptr = e.blood_alloc(bytes, 16) >>> 0
  assert(ptr !== 0)
  const dst = new Int32Array(2*n)
  const samples = [], copyNs = []
  for(let i = 0; i < frames + meta.warmup; ++i) {
    const begin = process.hrtime.bigint()
    const ok = e.frame(h, ptr, 2*n)
    const view = new Int32Array(e.memory.buffer, ptr, 2*n)
    const ready = process.hrtime.bigint()
    dst.set(view)
    const copied = process.hrtime.bigint()
    assert.equal(ok,1)
    if (i >= meta.warmup) {
      samples.push([Number(ready - begin),null,null])
      copyNs.push(Number(copied - ready))
    }
  }
  const steps = frames + meta.warmup
  for(let id = 0; id < n; ++id) {
    assert.equal(dst[id*2], id + steps * (id%19-9))
    assert.equal(dst[id*2+1], id%31 + steps * (id%23-11))
  }
  assert.equal(e.stop(h),1)
  e.blood_free(ptr,bytes)
  return {checksum:'all-xy-verified',samples,copyNs,bytes,wasmMemory:e.memory.buffer.byteLength}
}

const trials = []
const expected = new Map()
for(let round=0; round<rounds; ++round) {
  for(const [scene,n] of Object.entries(scenes)) {
    if (scene === 'wasm' && !web) continue
    for(let i=0; i<4; ++i) {
      const b = (i + round) % 4
      const trial = scene === 'wasm' ? wasm(b,n) : native(b,scene,n)
      const key = scene === 'parallel' ? 'serial' : scene
      if (!expected.has(key)) expected.set(key,trial.checksum)
      assert.equal(trial.checksum,expected.get(key), scene + ' ' + layouts[b])
      trials.push({round,scene,n,layout:layouts[b],...trial})
    }
    console.log(round+1,scene, 'OK')
  }
}

const pick = (sorted, q) => sorted[Math.ceil(q*sorted.length)-1]
const median = values => pick(values.sort((a,b)=>a-b),0.5)
// Replay outside measured processes, including the warmup mutations.
for(const t of trials) {
  if (t.round === 0 && /^(churn|tags|repack)/.test(t.scene)) {
    const args = [String(layouts.indexOf(t.layout)),t.scene,String(t.n),String(frames),'traffic']
    t.relocatedBytes = Number(execFileSync('./lab',args,{encoding:'utf8'})) / frames
  }
}
const rows = ['scene,n,layout,p50_ns,p95_ns,p99_ns,rss_bytes,setup_ns,setup_allocs,setup_bytes,tables,mean_allocs,mean_bytes,copy_p50_ns,relocated_bytes_per_tick']
for(const scene of Object.keys(scenes)) {
  for(const layout of layouts) {
    const runs = trials.filter(t=>t.scene===scene && t.layout===layout)
    if (!runs.length) continue
    const samples = runs.flatMap(t=>t.samples)
    const ns = samples.map(s=>s[0]).sort((a,b)=>a-b)
    const field = name => median(runs.map(t=>t[name]))
    const mean = i => scene==='parallel' || scene==='wasm' ? null : samples.reduce((a,s)=>a+s[i],0)/samples.length
    rows.push([scene,runs[0].n,layout,...[.5,.95,.99].map(q=>pick(ns,q)),
      ...['rss','setupNs','setupAllocs','setupBytes','tables'].map(field),
      mean(1),mean(2),scene==='wasm'? median(runs.flatMap(t=>t.copyNs)):null,runs[0].relocatedBytes].join(','))
  }
}
writeFileSync('results/samples.json',JSON.stringify({meta,trials})+'\n')
writeFileSync('results/summary.csv',rows.join('\n')+'\n')
console.log(rows.join('\n'))
