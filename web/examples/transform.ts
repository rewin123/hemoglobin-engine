import {
    App,
    DeltaTime,
    LinearRotation,
    LinearVelocity,
    Mut,
    Query,
    Transform,
    Update,
    linearMotion,
    system,
} from "hemoglobin-engine"

const app = await App.new()
try {
    app.addResource(DeltaTime({ seconds: 0.5 }))
    const ship = app.world.spawn(
        Transform({ translation: { y: 1 } }),
        LinearVelocity({ z: -8 }),
        LinearRotation({ y: 1 }),
    )

    const accelerate = system(Query(Mut(LinearVelocity)), (rows) => {
        for (const [v] of rows) v.z -= 2
    })
    app.addSystem(Update, accelerate)
    app.addSystem(Update, linearMotion.after(accelerate))
    await app.update()

    const t = app.world.get(ship, Transform)!
    console.log({ z: t.translation.z, quaternionY: t.rotation.y })
} finally {
    app.close()
}
