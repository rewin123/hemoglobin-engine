// Run after building the web package. Requires Playwright and Chromium.
// Host the page separately from the ES modules, exactly as for a static CDN.
const { chromium } = require("playwright")
const fs = require("node:fs")
const path = require("node:path")
const http = require("node:http")
const root = path.resolve(__dirname,"../../web")
const mime = { ".js":"text/javascript",".mjs":"text/javascript",".wasm":"application/wasm" }

async function server(handler) {
    const s = http.createServer(handler)
    await new Promise(resolve=>s.listen(0,"127.0.0.1",resolve))
    return { base: "http://127.0.0.1:" + s.address().port, close: () => s.close() }
}

async function main() {
    const cdn = await server((req,res) => {
        const filename = path.resolve(root,"." + req.url)
        const type = mime[path.extname(filename)]
        if (req.method!=="GET" || !filename.startsWith(root+path.sep) || !type || !fs.existsSync(filename)) {
            res.writeHead(404).end()
            return
        }
        res.writeHead(200,{"Access-Control-Allow-Origin":"*","Content-Type":type})
        fs.createReadStream(filename).pipe(res)
    })
    const host = await server((req,res) => {
        const imports = { "hemoglobin-engine": cdn.base+"/dist/index.js" }
        res.writeHead(200,{"Content-Type":"text/html"})
        res.end('<link rel="icon" href="data:,"><script type="importmap">'+JSON.stringify({imports})+'</script>')
    })
    try {
        const runs = []
        for(let i=0;i<5;i++) {
            const browser = await chromium.launch({executablePath:process.env.CHROMIUM || undefined})
            try {
                const page = await browser.newPage()
                await page.goto(host.base)
                const url = cdn.base+"/examples/showcase/bench.js"
                runs.push(await page.evaluate(async url => (await import(url)).benchmark(),url))
            } finally {
                await browser.close()
            }
        }
        const summary = {}
        for(const key of Object.keys(runs[0].samples)) summary[key] = runs.map(r=>r[key]).sort((a,b)=>a-b)[2]
        console.log(JSON.stringify({...summary,runs},null,2))
    } finally {
        host.close()
        cdn.close()
    }
}

main().catch(error=>{console.error(error); process.exitCode=1})
