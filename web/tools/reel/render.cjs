// Optional capture tool. The static game package does not depend on Playwright.
const { chromium } = require("playwright")
const fs = require("node:fs")
const http = require("node:http")
const path = require("node:path")
const graphics = require("./graphics.cjs")
const bench = require("../../../benchmarks/showcase/flight.json")
const build = require("../../../benchmarks/showcase/build.json")

const web = path.resolve(__dirname,"../..")
const mime = { ".js":"text/javascript", ".mjs":"text/javascript", ".wasm":"application/wasm", ".txt":"text/plain" }
const frames = [0,48,131,183,217,230,246,300,390,520,592,707,824,900,915,936,957,1058,1150,1173,1207,1248,1302,1392]

async function capture() {
    const preview = process.argv.includes("--preview")
    const directory = fs.mkdtempSync(path.resolve(preview?"preview-":"frames-"))
    console.log("Writing to",directory)
    const server = http.createServer((req,res) => {
        // During a hosted take relay the live mod only, on demand, without
        // rewriting source or including its network time in the simulation.
        if (process.env.DEMO_HOST && req.url === "/examples/showcase/rapid-patch.blood.txt") {
            const src = new URL(req.url, "https://"+process.env.DEMO_HOST)
            require("node:child_process").execFile("curl", [
                "--silent","--show-error","--fail","--max-time","20","--retry","2",
                "--write-out","%{http_code}",src.href
            ], {encoding:"buffer"}, (error, data) => {
                const status = error ? 502 : Number(data.subarray(-3).toString())
                console.log("GET", src.href, status)
                res.writeHead(status,{"Content-Type":"text/plain","Access-Control-Allow-Origin":"*"})
                res.end(error ? "" : data.subarray(0,-3))
            })
            return
        }
        if (req.url==="/") {
            res.writeHead(200,{"Content-Type":"text/html"})
            res.end('<script type="importmap">{"imports":{"hemoglobin-engine":"/dist/index.js"}}</script>'+
                '<canvas width="1280" height="720"></canvas>')
            return
        }
        const file = path.resolve(web,"."+req.url)
        const type = mime[path.extname(file)]
        if (!file.startsWith(web+path.sep) || !type || !fs.existsSync(file)) return res.writeHead(404).end()
        res.writeHead(200,{"Content-Type":type})
        fs.createReadStream(file).pipe(res)
    })
    await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve))
    let browser
    try {
        browser = await chromium.launch({executablePath:process.env.CHROMIUM || undefined})
        const page = await browser.newPage()
        await page.goto("http://127.0.0.1:"+server.address().port)
        await page.evaluate(()=>{window.scene = name => import("/examples/showcase/"+name+".js")})
        await page.evaluate(graphics, { bench, build, demoHost:process.env.DEMO_HOST })
        for (const i of preview ? frames : Array.from({length:1440},(_,i)=>i)) {
            const data = await page.evaluate(([index,preview])=>window.frame(index,preview),[i,preview])
            const file = path.join(directory,String(i).padStart(4,"0")+".jpg")
            fs.writeFileSync(file,Buffer.from(data,"base64"))
        }
    } finally {
        server.close()
        await browser?.close()
    }
}

capture().catch(error=>{console.error(error);process.exitCode=1})
