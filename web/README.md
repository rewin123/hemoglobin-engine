# Hemoglobin Engine для TypeScript и JavaScript

Компоненты регистрируются в работающем мире по мере использования. Они хранятся
в WebAssembly. Системы на TS и JS можно запускать по одной, через `Schedule` или `App`. Чтобы
добавить новый компонент, достаточно изменить код игры.

## Запуск готового пакета

Установи локальный архив в проект с ES-модулями. У пакета нет зависимостей
времени выполнения. Для запуска достаточно обычного JavaScript или
TypeScript. Декораторы, плагины компилятора и отдельный сборщик не нужны.

```sh
npm install ./hemoglobin-engine-0.5.0.tgz
```

```ts
import { Mut, Query, Without, component, createWorld, i32, system } from "hemoglobin-engine"

const Health = component({ hp: i32 })
const Regen = component({ amount: i32 })
const Frozen = component({})

const heal = system({
    heroes: Query(Mut(Health), Regen, Without(Frozen)),
    all: Query(Health),
}, ({ heroes, all }) => {
    for (const [health, regen] of heroes) health.hp += regen.amount
    let total = 0
    for (const [health] of all) total += health.hp
    return total
})

const world = await createWorld()
try {
    const hero = world.spawn(Health({ hp: 80 }), Regen({ amount: 5 }))
    world.spawn(Health({ hp: 25 }), Regen({ amount: 2 }), Frozen({}))
    const total = world.runSystem(heal)
    console.log({ hp: world.get(hero, Health)?.hp, total }) // { hp: 85, total: 110 }
} finally {
    world.close()
}
```

В Node.js 24 сохрани пример в файле `app.ts` в корне своего проекта
и запусти `node app.ts`. Можно скопировать готовый файл из
`node_modules/hemoglobin-engine/examples/health.ts`.

## App и плагины

`await App.new()` создаёт приложение вместе с миром. В `App.new(source)`
можно передать тот же источник WASM, что и в `createWorld`. Конструктор
`new App(world)` принимает уже созданный мир. В обоих случаях `app.close()`
освобождает мир и его рабочие потоки.

```ts
import { App, Mut, Query, Update, component, i32, system, type Plugin } from "hemoglobin-engine"

const Position = component({ x: i32 })
const move = system(Query(Mut(Position)), rows => {
    for (const [p] of rows) p.x++
})

function MotionPlugin(): Plugin {
    return {
        name: "motion",
        build(app) {
            app.addSystem(Update, move)
        },
    }
}

const app = await App.new()
try {
    app.add(MotionPlugin())
    const hero = app.world.spawn(Position({ x: 0 }))
    await app.run()
    console.log(app.world.get(hero, Position)?.x) // 1
} finally {
    app.close()
}
```

`app.add(plugin)` сразу вызывает синхронный `build(app)`. Плагин можно
реализовать классом или обычным объектом. Для фабрики укажи постоянное
`name`, чтобы повторные вызовы считались одним плагином. Без имени
движок узнаёт плагин по классу или по ссылке на обычный объект.
`app.hasPlugin(plugin)` проверяет тот же ключ. Плагин можно подключить из
другого плагина. Если `build` завершился ошибкой, закрой приложение
и создай новое, так как плагин уже мог изменить мир.

Добавь плагины и системы до запуска. `await app.run()` выполняет один кадр.
В своём игровом цикле вызывай `await app.update()` на каждом кадре.

1. Перед первым кадром один раз выполняются `PreStartup`, `Startup`, `PostStartup`.
2. Каждый кадр выполняются `First`, `PreUpdate`, `Update`, `PostUpdate`, `Last`.

Каждая стадия использует [Schedule](#schedule). В одной стадии можно связать
системы из разных плагинов через `before` и `after` и запускать независимые
системы в Worker. Все зависимости проверяются до первого вызова систем.
До завершения кадра мир занят. При сбое системы успешно завершённые стадии
запуска сохраняются, следующий вызов повторяет незавершённую стадию запуска.

[Пример с двумя плагинами](examples/app.ts) и [игровой цикл на Canvas](examples/orbits.js).

## Браузер без сборщика

Скопируй папки `dist` и `examples` рядом друг с другом в каталог статического
сайта. Раздавай их через HTTP. Страница `examples/index.html` загружает
`../dist/index.js` как ES-модуль и рисует орбиты на Canvas. Щелчок по полю
добавляет спутник. Для проверки локально из папки с этими каталогами запусти
`python3 -m http.server 3000 --bind 127.0.0.1` и открой
[пример](http://127.0.0.1:3000/examples/index.html).

По умолчанию `await createWorld()` ищет `hb.wasm` рядом с модулем. Если
сборщик переносит файл, передай `await createWorld(new URL("/hb.wasm", location.href))`.
Подойдут также байты или готовый `WebAssembly.Module`. Для нескольких миров
можно скомпилировать модуль один раз и создавать `new World(module)`. Каждый
мир владеет отдельным экземпляром WASM.

## Компоненты

Объявляй тип один раз и используй ту же функцию в системах и при создании
сущностей. Два вызова `component` дают разные типы даже с одинаковыми полями.
`component({})` создаёт метку. Например, `Frozen({})` можно проверить через
`With(Frozen)` или `Without(Frozen)` в списке аргументов `Query`.

| Поля | Тип TS | Значения |
|---|---|---|
| `i32`, `u32` | `number` | Целые в диапазоне соответствующего типа |
| `f32`, `f64` | `number` | Конечные числа. При записи `f32` округляется до одинарной точности |
| `i64`, `u64` | `bigint` | 64-битные целые со знаком и без знака |
| `bool` | `boolean` | `true` или `false` |

Схема плоская. Строки, массивы и вложенные объекты пока не поддерживаются.

## Мир и сущности

| Вызов | Результат |
|---|---|
| `world.spawn(...values)` | Новая сущность. Аргументы необязательны. При повторном типе остаётся последнее значение |
| `world.alive(e)` | Жива ли сущность именно в этом мире |
| `world.get(e, Health)` | Снимок для чтения или `undefined` |
| `world.insert(e, Health({ hp: 10 }))` | Добавляет или заменяет компонент. Возвращает `false` для недействительной сущности |
| `world.remove(e, Health)` | Прежнее значение или `undefined` |
| `world.despawn(e)` | Удаляет сущность со всеми компонентами. Возвращает `false`, если сущность недействительна |
| `world.clearTrackers()` | Сдвигает начало наблюдения за изменениями для всех систем мира |
| `world.close()` | Освобождает состояние и буфер обмена. Повторный вызов безопасен |

Храни объект сущности, возвращённый `spawn`. Числовой индекс может повториться
после удаления. Старая ссылка и ссылка из другого мира не дают доступа к новой сущности.

## Запросы и системы

Передай в `system` объект с запросами. Обработчик получит объект с теми же
именами, а за каждым именем будет итерируемая выборка. В примере выше
`heroes` даёт пары `[health, regen]`, а `all` даёт строки `[health]`.
Поля можно извлекать в любом порядке. Для одного запроса достаточно передать
его первым аргументом.

```ts
import { Mut, Query, component, f64, system } from "hemoglobin-engine"

const Position = component({ x: f64, y: f64 })
const Velocity = component({ dx: f64, dy: f64 })

const movement = system(Query(Mut(Position), Velocity), movers => {
    for (const [pos, vel] of movers) {
        pos.x += vel.dx
        pos.y += vel.dy
    }
})
```

- `world.runSystem(s)` вызывает функцию один раз и возвращает её результат,
  даже когда выборки пусты. Число запросов и компонентов в строке задаёт игра.
- `Query(Entity, Mut(Health), Regen, With(Player), Without(Frozen))`
  возвращает строки `[e, health, regen]`. Порядок столбцов задают аргументы
  с данными. Фильтры можно располагать между ними. Повтор одного типа в
  столбцах данных вызывает ошибку.
- `Mut(T)` разрешает запись. Компонент `T` без маркера доступен только для чтения.
  Запросы в одной системе видят изменения при следующем чтении того же
  компонента. Уже выданные снимки для чтения сохраняют прежнее значение.
  Обходить выборку можно несколько раз в пределах вызова.
- Прежние имена `query`, `mut`, `entity`, цепочки фильтров и позиционная
  запись `system(q1, q2, (first, second) => …)` продолжают работать.
  Например, `query(entity).changed(Health)` эквивалентен `Query(Entity, Changed(Health))`.
- Структурные изменения, закрытие мира и вложенный запуск в том же мире
  запрещены во время системы. Для удаления собери сущности в массив,
  верни его из системы и вызови `despawn` после `runSystem`.
- Для `world.runSystem` функция должна завершаться синхронно. Движок проверяет все изменяемые
  значения перед записью. Если функция выбросила исключение или одно из
  значений не прошло проверку, правки компонентов этой системы отбрасываются.
  Внешние действия JS, например отрисовка, сохраняются.

## Фильтры изменений

```ts
import { Added, Changed, Entity, Mut, Query, Removed, component, i32, system } from "hemoglobin-engine"

const Health = component({ hp: i32 })
const update = system({
    added: Query(Entity, Added(Health)),
    removed: Query(Entity, Removed(Health)),
    changed: Query(Mut(Health), Changed(Health)),
}, ({ added, removed, changed }) => {
    for (const [e] of added) console.log("added", e.index)
    for (const [e] of removed) console.log("removed", e.index)
    for (const [health] of changed) health.hp += 10
})
```

В [готовом примере](examples/changes.ts) одна и та же система вызывается
несколько раз. Храни объект `system(...)` между вызовами. Для каждого мира он
помнит свой последний успешный запуск через `world.runSystem` или `Schedule`.
До первого вызова учитывается вся история с момента создания мира. Вызови
`world.clearTrackers()` после загрузки сцены, чтобы пропустить начальные события
сразу для всех систем.

- `Added(T)` выбирает новые компоненты, включая добавленные при `spawn`.
  `Changed(T)` учитывает также замены через `insert` и каждую выданную
  строку с `Mut(T)`, даже если значение осталось прежним.
- `Removed(T)` выбирает живые сущности после снятия компонента. Повторное
  добавление сбрасывает отметку удаления. Уничтожение сущности очищает её историю.
- Все условия должны выполняться одновременно. Для нескольких типов укажи
  несколько маркеров, например `Query(Entity, Changed(Health), With(Player))`.
  Результат содержит только `[e]`. Для чтения здоровья укажи
  `Query(Entity, Health, Changed(Health))`, для записи — `Query(Entity, Mut(Health), Changed(Health))`.
- Отбор выполняется в WASM до вызова системы. Worker получает только
  запрошенные столбцы. Для `Changed(T)` планировщик учитывает конфликт
  с `Mut(T)`. Свяжи наблюдателя с писателем через `.after(writer)`,
  чтобы видеть его изменения в том же проходе.

## Schedule

Для работы на разных ядрах экспортируй системы из отдельного ES-модуля.
Метод `.inWorker(import.meta.url, "heal")` указывает модуль и имя экспорта.
Один и тот же файл загружается в основном потоке и в каждом Worker, поэтому
создание мира и запуск игры держи в точке входа приложения.

```ts
// systems.ts
import { Mut, Query, component, i32, system } from "hemoglobin-engine"

export const Health = component({ hp: i32 })
export const Energy = component({ amount: i32 })
export const Regen = component({ amount: i32 })

export const heal = system({
    heroes: Query(Mut(Health), Regen),
}, ({ heroes }) => {
    for (const [hp, regen] of heroes) hp.hp += regen.amount
}).inWorker(import.meta.url, "heal")

export const recharge = system(Query(Mut(Energy), Regen), rows => {
    for (const [energy, regen] of rows) energy.amount += regen.amount
}).inWorker(import.meta.url, "recharge")
```

```ts
// main.ts
import { Changed, Query, Schedule, createWorld, system } from "hemoglobin-engine"
import { Health, Energy, Regen, heal, recharge } from "./systems.js"

const world = await createWorld()
try {
    world.spawn(Health({ hp: 80 }), Energy({ amount: 10 }), Regen({ amount: 5 }))
    world.clearTrackers()
    const report = system(Query(Health, Energy, Changed(Health)), rows => {
        for (const [health, energy] of rows) console.log(health.hp, energy.amount)
    })
    const schedule = new Schedule()
    schedule.add(report.after(heal))
    schedule.add(heal)
    schedule.add(recharge.before(report))
    await schedule.run(world) // 85 15
} finally {
    world.close()
}
```

Скомпилируй оба файла в ES-модули или запусти готовый
[пример](examples/schedule.js) через `node examples/schedule.js`.
В браузере отдай файлы через HTTP вместе с `dist/worker.js` и остальными
модулями пакета. В Node.js используется `worker_threads`. Рабочие потоки
переиспользуются до `world.close()`.

- Обычные замыкания работают в основном потоке. Асинхронные системы могут
  перекрываться во время `await`. Для параллельных вычислений на CPU нужен
  `.inWorker(...)`. Вызов `world.runSystem` всегда остаётся локальным и синхронным.
- `new Schedule(n)` ограничивает число одновременно выполняющихся систем.
  По умолчанию берётся `navigator.hardwareConcurrency`, минимум два места.
  Для последовательного запуска используй `new Schedule(1)`.
- Два чтения одного типа совместимы. `Mut` исключает одновременное чтение или
  запись этого типа во всех запросах. `With` и `Without` проверяют только наличие.
  Порядок гарантируют только `before` и `after`. Методы можно соединять в цепочки.
  Цикл, отсутствующая система или повтор обнаруживаются до запуска.
- Во время `run` используй объявленные запросы. Получить компонент через
  `world.get`, изменить состав мира или запустить другой проход в этом же мире
  можно после завершения. Worker получает копии столбцов, а идентификаторы
  сущностей в нём действуют только в текущем вызове. Результаты функций игнорируются.
- После проверки изменений система публикует их перед запуском зависимых систем.
  При ошибке новые задачи не стартуют. `run` ждёт уже начатые задачи и отклоняет
  Promise. Изменения успешно завершённых систем сохраняются.

## Устройство и сборка из репозитория

Веб-мир использует общие с нативным движком сущности и разреженные пулы
Blood. Динамические схемы TS хранятся в отдельных пулах. Они не регистрируют
одноимённые типы Blood. Подбор сущностей выполняется в WASM. Адаптер читает
выбранные данные пакетами и после системы записывает изменения по типам.
Обмен включает копирование. Для массового доступа используй запросы вместо
вызова `get` на каждой строке.

Для сборки нужны Node.js, npm, Blood 0.0.28, Clang с целью wasm32 и wasm-ld.
Можно указать пути в `WASM_CC` и `BLOOD_WASM_LD`. Из каталога `web/` выполни

```sh
npm ci
npm test
node examples/health.ts
node examples/app.ts
node examples/changes.ts
node examples/schedule.js
npm pack
```

`npm test` собирает WASM и ES-модули, проверяет типы и запускает тесты
с настоящим движком в Node.js. Для сборки без тестов есть `npm run build`.
