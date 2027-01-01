use bevy_ecs::prelude::*;

#[derive(Component)]
struct Transform {
    translation: [f32; 3],
    _rotation: [f32; 4],
    _scale: [f32; 3],
}

#[derive(Component, Copy, Clone)]
struct LinearVelocity { x: f32, y: f32, z: f32 }

fn fly(mut birds: Query<(&mut Transform, &LinearVelocity)>) {
    for (mut p, v) in &mut birds {
        p.translation[0] += v.x * (1.0 / 64.0);
        p.translation[1] += v.y * (1.0 / 64.0);
        p.translation[2] += v.z * (1.0 / 64.0);
    }
}

fn main() {
    let mut w = World::new();
    let mut ids = Vec::with_capacity(100000);
    let velocity = LinearVelocity { x: 64.0, y: 128.0, z: -64.0 };
    for _ in 0..100000 {
        let transform = Transform {
            translation: [0.0; 3],
            _rotation: [0.0, 0.0, 0.0, 1.0],
            _scale: [1.0; 3],
        };
        ids.push(w.spawn((transform, velocity)).id());
    }
    let system = w.register_system(fly);
    for _ in 0..4 { w.run_system(system).unwrap(); }
    let mut sum = [0.0f32; 3];
    for id in ids {
        let t = w.get::<Transform>(id).unwrap();
        sum[0] += t.translation[0];
        sum[1] += t.translation[1];
        sum[2] += t.translation[2];
    }
    println!("{} {} {}", sum[0].to_bits(), sum[1].to_bits(), sum[2].to_bits());
}
