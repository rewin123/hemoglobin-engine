This is a Blood package (`package.blood` + `.blood` files).
Use [PRINCIPLES.md](PRINCIPLES.md) when designing features and reviewing changes.
Keep [README.md](README.md) accurate about what runs today. For a public API change,
update the affected example and choose checks based on the behavior at risk.

Run `blood guide` for syntax/laws, `blood guide std` for typed stdlib signatures, and `blood guide list` for all topics.
Run `blood check` and `blood test` after edits (both auto-sync disk).

Prefer small Blood traits for shared behavior and extension points. See principle 9.

## Layout

- Keep the engine in namespace `hb`. Public ECS contracts and queries live in `src/ecs/`, their storage internals in `src/ecs/storage/`.
- Keep built-in system behavior in `src/systems/`. Put game-specific code and runnable entry points in `examples/`.
- Place `*_tests.blood` beside their implementation. Put engine measurements in `benchmarks/`. The independent comparison package lives under `benchmarks/storage/` and has its own checks.
- Keep the root README navigation and run commands current when moving files.
