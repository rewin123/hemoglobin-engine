# 100,000 birds in one world

## Concept

A flock flies over the landscape. A few birds pass close enough for their wing movements to be clear.
The rest trace the shape of the flock in the distance, giving the on-screen count of 100,000 a sense of scale.

## Sequence

1. Start with a running scene. Show the bird count and the time taken by the latest simulation step.
2. Open the editor next to the flock. Highlight the horizontal speed multiplier in the Blood system and change `1.0` to `20.0`.
3. Compile the system in the browser. The birds accelerate from their current positions while the background stays unchanged.
   Return to the full scene.
4. Let viewers repeat the experiment. If they make a typo, highlight its location, keep the previous system active and preserve the edited text.

## Implementation

Each bird has an entity, position and velocity. Velocity is in units per second. The host supplies a time step in seconds.
The renderer handles model rotation, wing beats and the camera. Canvas 2D projects flight coordinates onto several bands.
Distant birds appear as dots. Nearby swallows have articulated wings, forked tails, visible breasts and flight feathers.
The wings bend at the elbows and wrists. Speeding up changes the horizontal displacement per step.
Wing beats and background motion keep their original rhythm.

```blood
@derive(System)
pub fn fly(birds: Query<(Mut<Transform>, LinearVelocity)>, dt: f32) {
    birds.each { mut p, v =>
        p.translation.x += v.x * dt * 1.0
        p.translation.y += v.y * dt
        p.translation.z += v.z * dt
    }
}
```

The compiler takes source text and component schemas. The resulting WASM module loops over matching rows in world memory.
The host binds parameters to columns in query order and swaps functions between ticks once the new module passes validation.
Recompiling preserves existing entities. The demo uses straight-line motion without a neighbor search.

## Pre-recording checks

- Read the number of processed entities from the world. Both columns must contain all 100,000 birds in matching order.
- With the same input velocity, replacing the system must multiply the x increment by 20.
  Movement along y and z and flock membership must remain unchanged.
- Time the system separately from model setup, rendering and recording. Always benchmark the original system with `1.0`.
