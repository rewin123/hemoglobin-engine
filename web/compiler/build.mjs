// Rebuild only the browser compiler. This is independent of the engine build.
// Read an upstream source tree, add our Blood files in a temporary clone and
// retain only a validated compiler.wasm. Never write into a user's Blood repo.
import { execFileSync } from "node:child_process"
import { cpSync, copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { basename, dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { createCompiler } from "./index.js"

const here = dirname(fileURLToPath(import.meta.url))
const input = process.argv[2] && resolve(process.argv[2])
if (!input || !existsSync(join(input, "compiler/syntax/parse.blood"))) {
    throw new Error("Usage: node web/compiler/build.mjs /path/to/blood-0.0.28 [output.wasm]")
}
const output = process.argv[3] ? resolve(process.argv[3]) : join(here, "compiler.wasm")
const version = execFileSync("blood", ["--version"], { encoding: "utf8" })
if (!/^blood 0\.0\.28\b/.test(version)) throw new Error("Expected Blood 0.0.28, got " + version.trim())

const work = mkdtempSync(join(tmpdir(), "hb-compiler-"))
try {
    const cwd = join(work, "upstream")
    cpSync(input, cwd, { recursive: true, filter: path => ![".git", ".blood"].includes(basename(path)) })
    for (const file of readdirSync(join(here, "src"))) {
        if (!file.endsWith(".blood.in")) continue
        copyFileSync(join(here, "src", file), join(cwd, "compiler", "mod_" + file.slice(0, -3)))
    }

    const target = join(work, "compiler.wasm")
    execFileSync("blood", [
        "build", "blood.browser_compile", "--target", "wasm32-unknown-unknown", "--emit", "cdylib",
        "--release", "-o", target,
    ], { cwd, stdio: "inherit" })

    const module = new WebAssembly.Module(readFileSync(target))
    if (WebAssembly.Module.imports(module).length) throw new Error("Browser compiler imports host functions")
    const program = createCompiler(module).compile(
        "@derive(System) pub fn test_step(q: Query<Mut<Transform>>) { q.each { mut p => p.x += 2.5 } }"
    )
    const memory = new WebAssembly.Memory({ initial: 1 })
    program.instantiate(memory)(2, 0)
    if (new Float32Array(memory.buffer)[10] !== 2.5) throw new Error("Compiler smoke test failed")
    copyFileSync(target, output)
    console.log("Built " + output)
} finally {
    rmSync(work, { recursive: true, force: true })
}
