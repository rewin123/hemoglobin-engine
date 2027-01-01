use bevy_ecs::prelude::*;
use std::time::Instant;
#[derive(Component)]
struct Position { x:i64, y:i64 }
#[derive(Component)]
struct Velocity { dx:i64, dy:i64 }
fn movement(mut query: Query<(&mut Position, &Velocity)>) {
    for (mut p,v) in &mut query { p.x += v.dx; p.y += v.dy; }
}
fn main(){
    let mut w=World::new();
    let mut spawn=w.spawn_batch((0..1_000_000).map(|x|(Position{x,y:0},Velocity{dx:1,dy:2})));
    let first=spawn.next().unwrap();
    drop(spawn);
    let id=w.register_system(movement);
    for _ in 0..8 {w.run_system(id).unwrap();}
    let mut samples=Vec::with_capacity(256);
    for _ in 0..256 {
        let start=Instant::now();
        w.run_system(id).unwrap();
        samples.push(start.elapsed().as_nanos());
    }
    assert_eq!(w.get::<Position>(first).unwrap().y,528);
    println!("ticks={}",w.get::<Position>(first).unwrap().x);
    for ns in samples {println!("{ns}");}
}
