# Компиляция систем Blood в браузере

`compiler.wasm` объединяет [парсер Blood 0.0.28](https://github.com/anomalyco/blood/blob/v0.0.28/compiler/syntax/parse.blood) и [генератор кода Hemoglobin](src/). Оба написаны на Blood. Компилятор разбирает текст, проверяет типы, схему запроса и разрешения на запись, затем создаёт отдельный модуль WebAssembly для каждого цикла. После загрузки компилятора правки работают офлайн. На сервер исходники не отправляются.

## Первый запуск

Разместите рядом `index.js`, `compiler.wasm` и [лицензии](licenses/) на HTTP-сервере или CDN. При загрузке с другого домена разрешите CORS для обоих файлов. Используйте MIME-типы `text/javascript` и `application/wasm`. Для npm путь импорта — `hemoglobin-engine/compiler`.

В ES-модуле на странице с корнем в каталоге `web/` можно выполнить такой код.

```js
import { loadCompiler } from "./compiler/index.js"

const cc = await loadCompiler()
const program = cc.compile(`
@derive(System)
pub fn fly(birds: Query<(Mut<Transform>, LinearVelocity)>, dt: f32) {
    birds.each { mut p, v =>
        p.translation += v * dt
    }
}`)

const memory = new WebAssembly.Memory({ initial: 1 })
const run = program.instantiate(memory)
const data = new Float32Array(memory.buffer)
data.set([4, 6, 8], 10)
run(1, 0, 40, 0.5)
console.log(data.slice(0, 3)) // [2, 3, 4]
```

`loadCompiler()` загружает соседний `compiler.wasm`. Можно передать URL, буфер с байтами или готовый `WebAssembly.Module`. Для синхронной инициализации из байтов или модуля используйте `createCompiler(input)`.

## Подключение к миру

```js
import { BloodGroup, bloodSystem, LinearVelocity, Transform } from "hemoglobin-engine"

const birds = new BloodGroup(100_000, program)
birds.data("LinearVelocity").fill(1)
birds.step(1 / 60)
console.log(birds.data("Transform").slice(0, 3))
birds.close()

const move = bloodSystem(program, { Transform, LinearVelocity }, () => [1 / 60])
world.runSystem(move) // world создан приложением
```

`BloodGroup` хранит фиксированный набор строк в памяти WASM. `group.replace(cc.compile(newText))` меняет систему между шагами и проверяет совместимость сигнатуры. При исключении предыдущая система остаётся активной. `bloodSystem` работает с обычным `World` и планировщиком. В этом варианте адаптер копирует совпавшие строки в отдельную память и записывает изменяемые компоненты обратно.

Для нескольких независимых запросов используйте `cc.compileQueries(source)`. Результат можно передать целиком в `bloodSystem`. Каждому запросу соответствует своё число строк. В теле функции укажите по одному циклу `.each` в порядке объявления запросов. Скалярные параметры идут после запросов и общие для всех циклов.

```blood
@derive(System)
pub fn tick(
    birds: Query<(Mut<Transform>, LinearVelocity)>,
    cells: Query<Mut<Vec2i>>,
    dt: f32
) {
    birds.each { mut p, v => p.translation = p.translation.add(v.scale(dt)) }
    cells.each { mut cell => cell = cell.add(Vec2i.new(1, -1)) }
}
```

При связывании с миром у векторных компонентов используйте `{ Vec2i: Vec2i.component }`.

## Компоненты и операции

Схему можно объявить в тексте или передать вторым аргументом в `compile` и `compileQueries`. При одновременной передаче должны совпасть имена полей, их порядок и тип.

```blood
@derive(Component)
struct Walker { x: f32, y: f32 }

@derive(Component)
struct Move { x: f32, y: f32 }

@derive(System)
pub fn travel(rows: Query<(Mut<Walker>, Move)>, dt: f32) {
    rows.each { mut p, v =>
        let step = v.scale(dt)
        p.x += step.x
        p.y += step.y * 2.0
    }
}
```

```js
const options = {
    components: {
        Walker: ["x", "y"],
        Move: ["x", "y"],
        Grid: { fields: ["x", "y"], kind: "i32" },
    },
}
```

- В одном компоненте все поля имеют тип `f32` или все `i32`. Стандартные схемы включают `Transform`, `LinearVelocity`, `LinearRotation`, `Position`, `Velocity` и шесть типов векторов. `Transform` даёт доступ к векторам `translation`, `rotation`, `scale` и плоским полям `x y z qx qy qz qw sx sy sz`.
- Последовательность полей `x y`, `x y z` или `x y z w` позволяет работать со всей записью как с вектором. Поддерживаются `Vec2`, `Vec3`, `Vec4`, `Vec2i`, `Vec3i`, `Vec4i`, конструкторы `.new(...)` и литералы наподобие `Vec3 { x: 1.0 }`.
- Для векторов доступны `.add`, `.sub`, `.mul`, `.scale`, `.dot`, для трёх координат ещё `.cross`. Векторы с плавающей точкой поддерживают `.div`, `.length` и `.length_squared`. В браузерном профиле можно также писать `+`, `-`, `*`, `/` и составные присваивания. Целочисленные операции сохраняют младшие 32 бита. Деление целых чисел не поддерживается.
- Компилятор выпускает операции WASM SIMD128 над `f32x4` и `i32x4`. В памяти строка занимает ровно 8, 12 или 16 байт. Неиспользуемые дорожки не считываются из соседних строк и не участвуют в сумме. Скалярные выражения используют скалярные инструкции.
- Поддерживаются `let`, присваивания, сравнения, `if` / `else`, логические операции, арифметика и методы `f32` для модуля числа, округления, квадратного корня и ограничения диапазона. При делении на ноль или извлечении корня из отрицательного числа действуют правила плавающей точки WASM.

## Формат и ограничения

`program.name` содержит имя функции, `params` — имена параметров `f32`, `columns` — упорядоченные описания колонок с полями `type`, `write`, `fields`, `stride` и опциональным `kind: "i32"`. Отсутствие `kind` означает `f32`. `stride` измеряется в байтах. Одна колонка хранит записи одного компонента в порядке совпавших сущностей. Внутри записи поля расположены подряд.

`program.instantiate(memory)` возвращает функцию `run(count, ...columnByteOffsets, ...f32Values)`. Она проверяет границы, выравнивание, пересечение изменяемых колонок и конечность параметров. `program.bytes` и `program.module` дают прямой доступ к модулю с единственным импортом `env.memory` и экспортом `run`. Прямой вызов экспорта обходит проверки JS.

Это профиль ECS с одной функцией `@derive(System)` в исходнике. Проверки и разворачивание запроса выполняет данный генератор кода. Полная семантика Blood, стандартная библиотека, пользовательские derive, произвольные вызовы, ресурсы, фильтры и команды недоступны. Каждый цикл должен содержать запись в `Mut<T>` через `mut`-привязку. Размер исходника ограничен 16 КиБ UTF-8, схем — 64 КиБ, результата — 512 КиБ. У выражений и вложенных блоков есть предел глубины. Ошибка `CompileError` содержит `line` и `column` с единицы, `offset` в UTF-16 и `byteOffset` в UTF-8 с нуля.

При работе с чужим кодом ограничивайте время компиляции через Web Worker, отделяйте память модов от остального мира и проверяйте значения перед записью в игру. Доверяйте только проверенной сборке самого компилятора.

## Проверка и пересборка

Для запуска тестов достаточно Node.js. Пересборка нужна при изменении `src/*.blood.in`. Требуются Blood 0.0.28, Clang с целью wasm32 и wasm-ld. Если линковщик не находится в PATH, укажите абсолютный путь в `BLOOD_WASM_LD`. Из корня репозитория выполните команды ниже.

```sh
node --test web/compiler/test.mjs
work=$(mktemp -d)
curl -fLsS https://codeload.github.com/anomalyco/blood/tar.gz/refs/tags/v0.0.28 -o "$work/blood.tar.gz"
tar -xzf "$work/blood.tar.gz" -C "$work"
node web/compiler/build.mjs "$work/blood-0.0.28"
node --test web/compiler/test.mjs
```

Скрипт копирует [исходники Blood](https://github.com/anomalyco/blood/tree/c3b7430d145ebedb7248e0b92a86780d14c8c211) во временный каталог, добавляет туда файлы профиля и собирает `blood.browser_compile` с `--target wasm32-unknown-unknown --emit cdylib --release`. Перед заменой файла он проверяет отсутствие импортов и обновление двух строк. Лицензия компилятора Blood — [MIT](licenses/LICENSE).
