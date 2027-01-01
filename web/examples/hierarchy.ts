import {
    App, ChildOf, DeltaTime, GlobalTransform, HierarchyPlugin,
    LinearVelocity, Transform, Update, linearMotion,
} from "hemoglobin-engine"

const app = await App.new()
try {
    app.add(HierarchyPlugin)
    app.addResource(DeltaTime({ seconds: 0.5 }))
    app.addSystem(Update, linearMotion)

    const car = app.world.spawn(Transform({ x: 10 }), LinearVelocity({ x: 4 }))
    const lamp = app.world.spawn(Transform({ x: 1, y: 0.5 }), ChildOf(car))
    await app.update()

    console.log("lamp x =", app.world.get(lamp, GlobalTransform)?.x) // 13
} finally {
    app.close()
}
