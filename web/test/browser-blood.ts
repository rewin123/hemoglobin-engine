import { BloodGroup, bloodSystem, LinearVelocity, Transform, Vec2i, Vec3, type System } from "hemoglobin-engine"
import { loadCompiler, type Program } from "hemoglobin-engine/compiler"

async function example(source: string) {
    const compiler = await loadCompiler()
    const program: Program = compiler.compile(source)
    const group = new BloodGroup(100, program)
    group.data("LinearVelocity").set([0, 1, 0])
    group.step(1)
    group.close()
    const point: Vec3 = Vec3(1, 2, 3)
    const position = Transform({ translation: point })
    const flight: System<void> = bloodSystem(compiler.compileQueries(source),
        { Transform, LinearVelocity, Vec2i: Vec2i.component }, () => [1])
    return { position, flight }
}
