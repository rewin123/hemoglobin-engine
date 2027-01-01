// Package only the runnable browser demo, the required runtime and distribution notices.
// Use relative URLs so a subpath on a static host works just like a dedicated domain.
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("../", import.meta.url))
const dir = process.argv[2] && resolve(process.argv[2])
if (!dir || dir === root || dir === resolve(root, "dist")) throw new Error("Specify a separate output directory")
const entry = "examples/showcase"
const copy = path => cpSync(join(root,path),join(dir,path),{recursive:true})
mkdirSync(dir, {recursive:true})
for (const name of readdirSync(join(root, "dist"))) {
    if (/\.(js|wasm)$/.test(name) && !name.startsWith("three")) copy("dist/"+name)
}
for (const file of ["index.js","compiler.wasm","licenses"]) copy("compiler/"+file)
for (const file of readdirSync(join(root,entry))) {
    if (file !== "index.html") copy(entry+"/"+file)
}
const html = readFileSync(join(root, entry, "index.html"),"utf8")
    .replaceAll('"../../', '"./')
    .replace('"./style.css"', '"./examples/showcase/style.css"')
    .replace('"./main.js"', '"./examples/showcase/main.js"')
writeFileSync(join(dir,"index.html"),html)
