import { BloodGroup } from "hemoglobin-engine"
import { loadCompiler } from "../../compiler/index.js"

let compiler
export async function simulation(count, source, columns) {
    const cc = await (compiler ??= loadCompiler())
    const compile = text => cc.compile(text, columns ? { components: columns } : {})
    const group = new BloodGroup(count, compile(source))
    return {
        count: group.count,
        data: name => group.data(name),
        step: (...args) => group.step(...args),
        replace(text) {
            const program = compile(text)
            group.replace(program)
            return program.bytes.byteLength
        },
        dispose: () => group.close(),
    }
}
