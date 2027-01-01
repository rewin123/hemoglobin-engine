//! Single-threaded Bevy ECS flight benchmark for wasm32-unknown-unknown.
//! The host buffer is touched only by init, setup and readback.
use bevy_ecs::prelude::*;
use bevy_ecs::system::SystemId;
use std::cell::RefCell;

#[derive(Component)]
#[repr(C)]
struct Transform {
    translation: [f32; 3],
    rotation: [f32; 4],
    scale: [f32; 3],
}

#[derive(Component)]
#[repr(C)]
struct LinearVelocity([f32; 3]);

const _: () = assert!(size_of::<Transform>() == 40 && size_of::<LinearVelocity>() == 12);

fn fly(In(dt): In<f32>, mut birds: Query<(&mut Transform, &LinearVelocity)>) {
    for (mut p, v) in &mut birds {
        let xyz = &mut p.translation;
        xyz[0] += v.0[0] * dt;
        xyz[1] += v.0[1] * dt;
        xyz[2] += v.0[2] * dt;
    }
}

struct Flight {
    world: World,
    system: SystemId<In<f32>>,
    entities: Vec<Entity>,
}

struct Bench {
    data: Vec<f32>,
    flight: Option<Flight>,
}

thread_local! {
    static BENCH: RefCell<Bench> = const {
        RefCell::new(Bench { data: Vec::new(), flight: None })
    };
}

/// Reserve a contiguous buffer of 10*N transform floats followed by 3*N velocity floats.
#[unsafe(no_mangle)]
pub extern "C" fn init(count: u32) -> *mut f32 {
    BENCH.with_borrow_mut(|bench| {
        bench.flight = None;
        let len = (count as usize).checked_mul(13).expect("too many rows");
        bench.data.clear();
        bench.data.resize(len, 0.0);
        bench.data.as_mut_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn setup() {
    BENCH.with_borrow_mut(|bench| {
        let n = bench.data.len() / 13;
        let (transforms, velocities) = bench.data.split_at(n * 10);
        let mut world = World::new();
        let rows = transforms.chunks_exact(10).zip(velocities.chunks_exact(3));
        let entities = world
            .spawn_batch(rows.map(|(p, v)| {
                (
                    Transform {
                        translation: [p[0], p[1], p[2]],
                        rotation: [p[3], p[4], p[5], p[6]],
                        scale: [p[7], p[8], p[9]],
                    },
                    LinearVelocity([v[0], v[1], v[2]]),
                )
            }))
            .collect();
        let system = world.register_system(fly);
        bench.flight = Some(Flight {
            world,
            system,
            entities,
        });
    });
}

/// Bevy's run_system_with is the input-taking variant of World::run_system.
#[unsafe(no_mangle)]
pub extern "C" fn step(dt: f32) {
    BENCH.with_borrow_mut(|bench| {
        let flight = bench.flight.as_mut().expect("call setup first");
        flight.world.run_system_with(flight.system, dt).unwrap();
    });
}

/// Resolve by original entity ID so verification is independent of Bevy query order.
#[unsafe(no_mangle)]
pub extern "C" fn readback() {
    BENCH.with_borrow_mut(|bench| {
        let flight = bench.flight.as_ref().expect("call setup first");
        for (&id, row) in flight.entities.iter().zip(bench.data.chunks_exact_mut(10)) {
            let p = flight.world.get::<Transform>(id).unwrap();
            row[..3].copy_from_slice(&p.translation);
        }
    });
}
