// Run after npm run build. The result opens from file: without a server or a cache.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { dirname, extname, join, relative, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"

const web = fileURLToPath(new URL("../", import.meta.url))
const showcase = join(web, "examples/showcase")
const index = join(showcase, "index.html")
const out = resolve(process.argv[2] ?? "Hemoglobin-Showcase.html")
const read = file => readFileSync(file, "utf8")
if (out === index || extname(out).toLowerCase() !== ".html") throw new Error("Choose a separate .html output file")
if (!existsSync(join(web, "dist/hb.wasm"))) throw new Error("Run npm run build in web/ first")

let html = read(index)
const mapTag = /<script\s+type="importmap">([\s\S]*?)<\/script>/
const entryTag = /<script\s+type="module"\s+src="([^"]+)"><\/script>/
const map = html.match(mapTag), entry = html.match(entryTag)
if (!map || !entry) throw new Error("Expected the showcase import map and module entry")
const aliases = JSON.parse(map[1]).imports

const files = []
const seen = new Set()
const mime = {
    ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm",
    ".txt": "text/plain;charset=utf-8", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml",
}

// Showcase modules use literal ES imports and new URL(relativePath, import.meta.url).
// Canonical names preserve a single module instance across aliases and import cycles.
const modulePath = /(\b(?:import|export)\s*(?:(?:[\w$]+\s*,\s*)?(?:[\w$]+|\{[^{}]*\}|\*(?:\s+as\s+[\w$]+)?)\s*from\s*|\(\s*)?)(["'])([^"'\n]+)\2/g
const resource = /\bnew\s+URL\(\s*(["'])(\.\.?\/[^"'\n]+)\1\s*,\s*import\.meta\.url\s*\)/g
function include(spec, parent) {
    const file = Object.hasOwn(aliases, spec)
        ? resolve(showcase, aliases[spec])
        : resolve(dirname(parent), spec)
    const path = relative(web, file).split(sep).join("/")
    if (path.startsWith("../") || (!spec.startsWith(".") && !Object.hasOwn(aliases, spec))) {
        throw new Error("Unresolved offline dependency " + spec + " in " + parent)
    }
    const id = "hb-offline/" + path
    if (seen.has(id)) return id
    seen.add(id)
    const type = mime[extname(file)]
    if (!type) throw new Error("Unsupported offline asset " + path)
    if (type === "text/javascript") {
        const source = read(file)
            .replace(/^\/\/# sourceMappingURL=.*$/gm, "")
            .replace(modulePath, (match, prefix, quote, name) =>
                name.startsWith("node:") ? match : prefix + JSON.stringify(include(name, file)))
            .replace(resource, (_, quote, name) => "new URL(" + JSON.stringify(include(name, file)) + ")")
        files.push([id, type, source])
    } else {
        files.push([id, type, readFileSync(file, "base64")])
    }
    return id
}

// Files are listed dependencies first. Direct blob URLs work inside module workers,
// which have no document import map. The map resolves the remaining cyclic imports.
function install(files) {
    const imports = Object.create(null)
    for (const [name, type, data] of files) {
        const content = type === "text/javascript"
            ? data.replace(/"(hb-offline\/[^"]+)"/g, (match, key) => imports[key] ? JSON.stringify(imports[key]) : match)
            : Uint8Array.from(atob(data), c => c.charCodeAt(0))
        imports[name] = URL.createObjectURL(new Blob([content], { type }))
    }
    const map = document.createElement("script")
    map.type = "importmap"
    map.textContent = JSON.stringify({ imports })
    document.head.append(map)
}

const entryName = include(entry[1], index)
const json = JSON.stringify(files).replaceAll("<", "\\u003c")
html = html
    .replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, path) => "<style>" + read(resolve(showcase, path)) + "</style>")
    .replace(mapTag, () => "<script>(" + install.toString() + ")(" + json + ")</script>")
    .replace(entryTag, () => '<script type="module">import "' + entryName + '"</script>')

// Retain distribution notices as readable text, including optional benchmark vendors.
const notices = []
for (const folder of [join(web, "compiler/licenses"), join(showcase, "vendor")]) {
    for (const name of readdirSync(folder).sort()) {
        if (/license|notice/i.test(name)) notices.push(name + "\n\n" + read(join(folder, name)))
    }
}
const escaped = notices.join("\n\n").replaceAll("&", "&amp;").replaceAll("<", "&lt;")
html = html.replace("</body>", () =>
    '<details style="margin:2rem auto;max-width:1280px;color:#abaeba;font-size:.8rem">' +
    '<summary>Third-party licenses</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">' +
    escaped + "</pre></details>\n</body>")

mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, html)
console.log(out + " (" + Buffer.byteLength(html) + " bytes, " + files.length + " files, " + notices.length + " notices)")
