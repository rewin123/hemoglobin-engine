import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, realpathSync } from "node:fs"
import { delimiter, dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const web = dirname(fileURLToPath(import.meta.url))
const dist = join(web, "dist")
mkdirSync(dist, { recursive: true })
const env = { ...process.env }
const suffix = process.platform === "win32" ? ".exe" : ""
const find = (name) => env.PATH.split(delimiter).map(dir => join(dir, name + suffix)).find(existsSync)
const clang = env.WASM_CC || find("clang")
if (!env.BLOOD_WASM_LD && !find("wasm-ld") && clang && existsSync(clang)) {
    const linker = join(dirname(realpathSync(clang)), "wasm-ld" + suffix)
    if (existsSync(linker)) env.BLOOD_WASM_LD = linker
}
execFileSync("blood", [
    "build", "hb.web_new", "--target", "wasm32-unknown-unknown", "--emit", "cdylib",
    "--release", "-o", join(dist, "hb.wasm"),
], { cwd: dirname(web), env, stdio: "inherit" })
