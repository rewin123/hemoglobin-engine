# Векторы в TypeScript и JavaScript

В библиотеке `Vec3` обозначает и тип, и функцию. Она возвращает обычный объект
`{ x, y, z }`. Поля можно менять. Методы `Vec3` принимают такие же объекты, в том
числе координаты из `Transform` и строки `LinearVelocity`.

```ts
import { Vec2i, Vec3, Vec4, Transform, LinearVelocity } from "hemoglobin-engine"

const origin: Vec3 = { x: 1, y: 0, z: -1 }
const velocity = Vec3(4, 0, 2)
const end = Vec3.add(origin, Vec3.scale(velocity, 0.5))
console.log(end) // { x: 3, y: 0, z: 0 }

const pose = Transform({ translation: end, rotation: Vec4(0, 0, 0, 1) })
const speed = LinearVelocity(velocity)
const tile = Vec2i(7, -3)
```

## Форматы и арифметика

| Поля | Дробные числа | Целые числа со знаком | Размер строки ECS |
| --- | --- | --- | --- |
| `x, y` | `Vec2` | `Vec2i` | 8 байт |
| `x, y, z` | `Vec3` | `Vec3i` | 12 байт |
| `x, y, z, w` | `Vec4` | `Vec4i` | 16 байт |

Все шесть функций заполняют пропущенные координаты нулями. У каждой есть методы
`add(a, b)`, `sub(a, b)`, `mul(a, b)` для покомпонентных операций, `scale(a, k)`
для умножения на число и `dot(a, b)` для скалярного произведения. Векторное
произведение `cross(a, b)` есть у `Vec3` и `Vec3i`. Операции сохраняют аргументы
и возвращают новый объект или число.

Дробные координаты и промежуточные результаты округляются до `f32`.
Целочисленные функции принимают точные целые числа JavaScript
(`Number.isSafeInteger`). Они приводят значения и результаты к знаковому
`i32` с переполнением по модулю 2³². Например, `Vec2i(0xffffffff, 0).x`
равен `-1`. При вставке необработанного объекта в ECS действуют проверки
полей компонента. Для `i32` требуется число в диапазоне от −2³¹ до 2³¹−1,
а для `f32` — конечное значение после округления.

## Вектор как компонент и система Blood

`Vec3.component` — самостоятельный тип компонента. Его можно добавить той же
сущности, что и `LinearVelocity`. У них совпадают поля, а данные хранятся
независимо. Пример ниже удваивает координаты клеток через встроенный компилятор
браузерного профиля Blood.

```ts
import { Vec2i, bloodSystem, createWorld } from "hemoglobin-engine"
import { loadCompiler } from "hemoglobin-engine/compiler"

const compiler = await loadCompiler()
const program = compiler.compile(`
@derive(System)
pub fn expand(rows: Query<Mut<Vec2i>>) {
    rows.each { mut tile =>
        tile = tile.add(tile)
    }
}`)
const expand = bloodSystem(program, { Vec2i: Vec2i.component })
const world = await createWorld()
try {
    const id = world.spawn(Vec2i.component(Vec2i(7, -3)))
    world.runSystem(expand)
    console.log(world.get(id, Vec2i.component)) // { x: 14, y: -6 }
} finally {
    world.close()
}
```

## Где работает SIMD

При первом вызове арифметического метода JS синхронно создаёт экземпляр
встроенного модуля WebAssembly SIMD128. Отдельной загрузки файла нет.
Модуль обрабатывает четыре координаты за инструкцию, дополняя короткие
векторы нулями. Скалярное произведение суммирует результаты слева направо.
Нужна среда с поддержкой WebAssembly SIMD128 и разрешением на компиляцию WASM.

Вызов метода из JS включает запись аргументов и получение результата.
Для массовых обновлений компилируй весь цикл в систему. `bloodSystem`
связывает её с запросом мира и копирует выбранные строки в буфер на время
выполнения. При постоянном составе группы `BloodGroup` позволяет держать
колонки в памяти WASM между тактами.

## Проверка ядра

В репозитории уже есть [сгенерированный модуль](../web/src/vectors-wasm.ts).
После изменения [исходника на C](../web/bridge/vectors.c) обнови его из корня
репозитория командой `node web/bridge/vectors.mjs`. Для этого нужны Clang с
целевой платформой wasm32 и wasm-ld. Можно указать путь к Clang через
`WASM_CC`. С аргументом генератор записывает бинарный файл для проверки
в `wasm-objdump` из WABT.

```sh
node web/bridge/vectors.mjs /tmp/hb-vectors.wasm
wasm-objdump -d /tmp/hb-vectors.wasm | grep -E 'f32x4|i32x4|i8x16.shuffle'
```
