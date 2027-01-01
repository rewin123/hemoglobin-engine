# Bevy ECS в браузерном тесте полёта

Система [fly](src/lib.rs) обновляет три координаты каждой птицы за один вызов `World::run_system_with(id, dt)`. Это вариант `run_system` с входным параметром `f32`. Мир, сущности и зарегистрированная система сохраняются между вызовами. Поворот, масштаб и скорость остаются прежними.

## Сборка и проверка

Проверено с Rust 1.101.0 и `bevy_ecs` 0.20.1 с обычными возможностями по умолчанию. Цель `wasm32-unknown-unknown`. В [Cargo.toml](Cargo.toml) задан профиль release с `opt-level = 3`, `lto = "fat"`, `codegen-units = 1`, `panic = "abort"` и `strip = "symbols"`. Дополнительные `RUSTFLAGS` не требуются.

Из каталога `benchmarks/showcase/bevy-wasm` выполните команды ниже.

```sh
rustup target add wasm32-unknown-unknown
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$PWD/target}"
cargo build --release --locked --target wasm32-unknown-unknown
wasm="$CARGO_TARGET_DIR/wasm32-unknown-unknown/release/bevy_flight.wasm"
node verify.mjs "$wasm"
```

Для [браузерного замера](../../../web/examples/showcase/bench.js) разместите полученный файл рядом с демонстрацией в `web/examples/showcase/vendor/bevy.wasm`. Модуль не имеет импортов. Обвязка wasm-bindgen для запуска не требуется.

## ABI

1. Создайте экземпляр через `new WebAssembly.Instance(module, {})`. Вызовите `ptr = exports.init(count) >>> 0`.
2. В `new Float32Array(exports.memory.buffer, ptr, 13 * count)` запишите подряд все Transform по 10 значений `x y z qx qy qz qw sx sy sz`, затем все LinearVelocity по 3 значения `x y z` в том же порядке сущностей.
3. Вызовите `exports.setup()` для создания мира. Для разогрева и каждого измеряемого шага вызывайте только `exports.step(Math.fround(1 / 60))`.
4. Вне замера вызовите `exports.readback()` и создайте новый `Float32Array` по тому же адресу. Память может вырасти при создании мира. Первые три значения каждой записи Transform содержат текущие координаты из мира в исходном порядке.

Повторный `init` сбрасывает мир и может вернуть другой адрес. `verify.mjs` проверяет отсутствие импортов и результаты для 0, 1, 100 000 и 3 строк с несколькими значениями шага.
