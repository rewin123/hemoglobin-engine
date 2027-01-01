# Hemoglobin Engine (Hb)

Экспериментальный ECS-движок на [Blood](https://github.com/anomalyco/blood).
Один `World` хранит компоненты разных типов. Добавить новый тип можно в коде игры,
без списка компонентов в движке и без `@derive(World)`.

## Blood в браузере

[Открыть демо и запустить Benchmark](https://hemoglobin-engine.aloftlens128.chatgpt.site/)

[Четыре интерактивные сцены](web/examples/showcase/) демонстрируют полёт
100 000 птиц с редактором систем, добычу блоков от первого лица,
падение метеора в городе с 10 000 жителей и орбитальную станцию с моделью атмосферы и загружаемыми модами.
Кнопка Benchmark сравнивает обновление координат на Blood, JS, bitECS и
Bevy ECS в одном браузере. [Методика и замеры](benchmarks/showcase/README.md)
и [планы четырёх сцен](docs/showcase/README.md) лежат рядом с исходниками.

Из каталога web выполните `npm ci`, `npm run build` и `python3 -m http.server 8080`.
Откройте `http://localhost:8080/examples/showcase/`. Владельцу готового
[статического пакета](web/README.md#редактор-blood-в-браузере) достаточно HTTP
или CDN. Встроенный [компилятор](web/compiler/README.md) поддерживает
численные системы с несколькими Query, арифметику и SIMD. Это подмножество
Blood без произвольной стандартной библиотеки и пользовательских derive.

[Связи ChildOf, Parent и Children](docs/showcase/hierarchy.md) и
`HierarchyPlugin` вычисляют мировую аффинную матрицу для рендера.
Запустите `blood run hb.hierarchy_example.main`. [Векторы SIMD](docs/vectors.md)
доступны в Blood и [TypeScript](docs/vectors-ts.md) для размерностей 2, 3 и 4
с координатами f32 или i32.

## 3D и Three.js

В [Penguin Drift](web/examples/penguin-drift/index.html) веди стаю по ледяной
трассе к океану. На пути можно собрать до 576 пингвинов, прыгать с трамплинов
и разбивать снежные стены. Каждый спутник живёт в ECS. Three.js рисует
стаю через `InstancedMesh`. [Игровые системы](web/examples/penguin-drift/game.js)
можно запустить даже без графики.

В [«Солнечном пролёте»](web/examples/solar/index.html) нужно вести корабль
между барьерами и собирать кольца. Камера, освещение, позиции и видимость
управляются системами ECS. Игровая система задаёт крен корабля через
обычный `THREE.Object3D`. Для запуска нужны браузер с WebGL 2 и собранный веб-пакет.

```sh
cd web
npm ci
npm run build
python3 -m http.server 3000 --bind 127.0.0.1
```

- [Penguin Drift](http://127.0.0.1:3000/examples/penguin-drift/) — рули стрелками,
  A/D или пальцем. Пробел или экранная кнопка отвечает за прыжок. Esc ставит игру на паузу.
- [Солнечный пролёт](http://127.0.0.1:3000/examples/solar/) — пробел запускает заезд,
  стрелки и A/D управляют кораблём. На телефоне веди пальцем по экрану.

[Веб-рендер](web/README.md#threejs-и-ecs) подключается через `ThreeRenderPlugin`.
У игры есть прямой доступ к Three.js. Каждую готовую систему можно отключить,
заменить или дополнить. Основной модуль работает без Three.js, а сменить
бэкенд между кадрами можно через `setRenderBackend`. Для нативного Blood
графический бэкенд пока отсутствует.

## Нативные 3D-компоненты

[Transform](src/systems/transform.blood) хранит локальную позицию, кватернион
и масштаб. По умолчанию объект находится в начале координат, без поворота
и с единичным масштабом. `LinearVelocity` задаёт смещение за секунду по
осям родителя, `LinearRotation` задаёт вектор угловой скорости в локальных
осях в радианах за секунду. Компоненты скоростей независимы.

```blood
let world = hb.World.new()
defer hb.World.close(move world)
world.insert_resource(hb.DeltaTime { seconds: 0.5 })
let ship = world.spawn((
    hb.Transform.from_xyz(0.0, 1.0, 0.0),
    hb.LinearVelocity { z: -8.0 },
    hb.LinearRotation { y: 1.0 },
))
world.run_system(hb.linear_motion.system)
```

Для `App` добавь `app.add_system(.Update, hb.linear_motion.scheduled())`
и обновляй `DeltaTime` перед каждым кадром. Вызов системы явный. Та же
математика доступна [из TypeScript](web/README.md#нативные-компоненты-blood).
При вызове `linearMotion` из JS в WASM передаётся длительность шага.
Позиции, скорости и кватернионы остаются в пулах Blood.

Запусти `blood run hb.transform_example.main` или, после сборки веб-пакета,
`node web/examples/transform.ts`. [Замер стоимости движения](benchmarks/README.md#движение-в-webassembly)
сравнивает три способа обновления одной и той же сцены.

## TypeScript и JavaScript

В [веб-пакете](web/README.md) компоненты и системы можно определять прямо
в TS или JS. Для новых схем не нужно пересобирать WebAssembly. Мир хранит
компоненты между вызовами. Для динамических схем адаптер передаёт данные пакетами.

Имена запросов задают поля аргумента системы. TypeScript выводит типы
столбцов из `Query`. Для доступа к компоненту нужны сам тип или `Mut(T)`.
Фильтры `With`, `Without`, `Added`, `Changed` и `Removed` только отбирают строки.
Декораторы и специальный сборщик не нужны.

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

Для одного запроса есть короткая форма `system(Query(Mut(Position), Velocity), movers => { … })`.
Обе формы работают с `world.runSystem` и `Schedule`.
[Пример с наблюдением за изменениями](web/examples/changes.ts).

Для запуска из исходников нужны Node.js, Blood 0.0.28, Clang с поддержкой
wasm32 и wasm-ld. Пример на TypeScript запускается в Node.js 24.

```sh
cd web
npm ci
npm test
node examples/health.ts
node examples/resources.ts  # ресурс дистанции и параметры плагина
node examples/app.ts        # два плагина и два кадра, x = 6
node examples/changes.ts    # добавление, замена и снятие компонента
node examples/schedule.js   # две системы в Worker, затем вывод 85 15
```

В [примере на Canvas](web/examples/index.html) одна система обновляет
координаты спутников, другая рисует их. [Инструкции для браузера](web/README.md).

## Быстрый старт

Из корня проекта с Blood 0.0.28 запусти один из [примеров](examples/).

```sh
blood run                  # корабль подбирает маяк на пятом такте
blood run hb.example.main  # здоровье героя растёт с 80 до 85
blood run hb.resources_example.main # общий счётчик дистанции, distance = 6
blood run hb.app_example.main       # два плагина и два кадра, x = 6
blood run hb.commands_example.main  # запуск и удаление корабля, x = 5
blood run hb.schedule_example.main  # две цепочки систем, x = 3, hp = 24
blood run hb.changes_example.main   # наблюдение за Health
```

Во [втором примере](examples/components.blood) компоненты игры `Health`, `Regen`
и `Frozen` объявлены с `@derive(hb.Component)`. Лечение пропускает замороженных героев.

## App и плагины

`App` владеет миром, реестром плагинов и расписаниями стадий. При `app.add`
движок сразу вызывает `build`. Плагин получает изменяемое приложение и может
создавать сущности, подключать другие плагины и регистрировать системы.

```blood
@derive(hb.System)
priv fn setup_scene(mut commands: hb.Commands) {
    commands.spawn((hb.Position { x: 0, y: 0 }, hb.Velocity { dx: 2, dy: 0 }))
}

@derive(Copy)
struct MotionPlugin {}

impl hb.Plugin for MotionPlugin {
    fn build(plugin: MotionPlugin, mut app: hb.App) {
        app.add_system(.Startup, setup_scene.scheduled())
        app.add_system(.Update, hb.movement.scheduled())
    }
}

pub fn main() fails { hb.ScheduleError } {
    let app = hb.App.new()
    defer hb.App.close(move app)
    app.add(MotionPlugin {})
    app.run()?
}
```

В [примере на Blood](examples/app.blood) и [версии на TypeScript](web/examples/app.ts)
плагин игры подключает движение. В начале игры скорость увеличивается с 2 до 3.
После первого кадра координата равна 3, после второго равна 6.

| Когда | Порядок стадий |
|---|---|
| Один раз перед первым кадром | `PreStartup` → `Startup` → `PostStartup` |
| Каждый кадр, включая первый | `First` → `PreUpdate` → `Update` → `PostUpdate` → `Last` |

- `run()` по умолчанию выполняет один кадр. Для игрового цикла вызывай
  `update()` на каждом кадре. Между кадрами можно менять `app.world`.
- Зарегистрируй плагины и системы до запуска. В Blood первый экземпляр
  каждого типа плагина определяет его настройки. Повторный `add` пропускается,
  даже при вложенном подключении. Проверить регистрацию можно через
  `app.has_plugin<MotionPlugin>()`.
- Внутри стадии системы разных плагинов можно связать через `before` и `after`.
  Все стадии проверяются до запуска первой системы. Для связи между стадиями
  достаточно их порядка в таблице.
- В Blood вызовы, зарегистрированные плагинами, выполняются последовательно
  на потоке владельца мира. Blood 0.0.28 запрещает передачу сохранённых
  указателей на функции рабочим потокам. Для параллельного запуска доступен
  [типизированный Schedule](#параллельное-расписание) с `schedule.run(mut app.world)?`.
  В [веб-пакете](web/README.md#app-и-плагины) каждая стадия работает через
  `Schedule` с поддержкой Worker.

В [Bevy App](https://github.com/bevyengine/bevy/blob/main/crates/bevy_app/src/app.rs)
хранит набор [SubApp](https://github.com/bevyengine/bevy/blob/main/crates/bevy_app/src/sub_app.rs),
функцию запуска и резервный обработчик ошибок. У каждого `SubApp` свой мир,
реестр плагинов и выбранное расписание. В Hemoglobin пока один мир, один способ
запуска и метод [Plugin.build](https://github.com/bevyengine/bevy/blob/main/crates/bevy_app/src/plugin.rs).
Из [стадий Bevy](https://github.com/bevyengine/bevy/blob/main/crates/bevy_app/src/main_schedule.rs)
взяты стадии запуска и кадра без фиксированного шага и загрузки сцен.

## Ресурсы

Ресурс хранит одно значение своего типа на мир. В [игре](web/examples/solar/game.js)
ресурс `Race` содержит дистанцию, скорость и очки. Плагин подключается через
`app.add(FlightPlugin)`. Системы `Startup` создают сущности через `Commands`,
а системы `Update` обрабатывают ввод, движение, столкновения и камеру.

```ts
const Race = resource({ distance: f32(0) })
const drive = system({ race: ResMut(Race) }, ({ race }) => {
    race.distance += 3
})

const FlightPlugin = plugin(app => {
    app.addResource(Race())
    app.addSystem(Update, drive)
})
```

В [веб-версии](web/README.md#ресурсы-и-команды) есть `Res` для чтения
и `ResMut` для записи, включая системы Worker. В Blood ресурсом может быть
любой тип, удовлетворяющий `std.Storable`. Отдельный derive не нужен.

```blood
@derive(Copy)
struct Race { distance: i64 = 0 }

@derive(hb.System)
priv fn drive(race: hb.ResMut<Race>) {
    let _ = race.update { mut run => run.distance += 3 }
}
```

- При сборке вызови `app.add_resource(Race {})`. В работающем мире доступны
  `insert_resource`, `has_resource<T>()`, `get_resource<T>()` и `remove_resource<T>()`.
- Параметры `Res<T>` и `ResMut<T>` дают снимок через `get()` для `T: std.Clone`.
  Результат имеет тип `Option<T>`. При отсутствии ресурса или занятом
  заимствовании `ResMut.update` возвращает `false`.
- В типизированном `Schedule` два чтения совместимы, запись исключает другие
  обращения к тому же ресурсу. Ресурс и компонент одного типа независимы.
  Данные со `std.Pinned` обрабатываются на потоке владельца мира.

[Пример на Blood](examples/resources.blood) и [пример на TypeScript](web/examples/resources.ts).

## Отложенные команды в Blood

Добавь `mut commands: hb.Commands` в любом месте списка аргументов
`@derive(hb.System)`. Система может менять состав мира прямо из `each`.
Например, при старте корабли получают скорость и покидают док.

```blood
@derive(Copy, hb.Component)
struct Docked {}

@derive(hb.System)
priv fn launch(
    ships: hb.SystemQuery<hb.Entity, hb.With<Docked>>,
    mut commands: hb.Commands
) {
    ships.each { ship =>
        commands.remove<Docked>(ship)
        commands.insert(ship, hb.Velocity { dx: 5, dy: 0 })
    }
}
```

Вызови `world.run_commands(launch.system)` для одного запуска. Метод возвращает
результат системы. В `App` и `Schedule` используй обычный `launch.scheduled()`.
Если корабли создаёт система `setup` на той же стадии, задай
`launch.scheduled().after(setup.scheduled())`.

Все вызовы попадают в одну очередь. Движок применяет их в порядке вызова
после выхода из системы, до запуска её зависимых систем. Внутри `launch`
повторный запрос ещё видит корабли в доке. После возврата уже работают
фильтры `Removed<Docked>` и `Added<hb.Velocity>`.

| Вызов | Действие после выхода из системы |
|---|---|
| `commands.spawn(bundle)` | Создать сущность с компонентом или набором компонентов |
| `commands.insert(e, bundle)` | Добавить или заменить компоненты сущности |
| `commands.remove<T>(e)` | Снять компонент типа `T` |
| `commands.despawn(e)` | Удалить сущность и все её компоненты |
| `commands.insert_resource(value)` | Установить ресурс по типу значения |
| `commands.remove_resource<T>()` | Удалить ресурс типа `T` |
| `commands.queue(action)` | Выполнить игровую команду с реализацией `hb.Command` |

`spawn` возвращает `()`. Идентификатор появится при обработке очереди, его
можно получить в следующей системе через `SystemQuery<hb.Entity, ...>`.
Встроенные команды для уже удалённых сущностей пропускаются, даже если
движок успел выдать тот же слот другой сущности. Значения в очереди должны
удовлетворять `std.Storable`. Для своей команды реализуй
`fn apply(move command: MyCommand, mut w: hb.World)`.

[Запускаемый пример](examples/commands.blood) и [реализация очереди](src/ecs/commands.blood).
В TypeScript доступен [параметр Commands](web/README.md#ресурсы-и-команды).

## Системы

Передай функцию в `world.run_system`. По типу её параметра движок подготовит
запросы к текущему миру. В примере система читает `Regen` и меняет `Health`.

```blood
priv fn heal(heroes: hb.SystemQuery<(hb.Mut<Health>, Regen), hb.Without<Frozen>>) {
    heroes.each { mut health, regen => health.hp += regen.amount }
}

priv fn demo() -> Option<Health> {
    let world = hb.World.new()
    defer hb.World.close(move world)

    let hero = world.spawn((Health { hp: 80 }, Regen { amount: 5 }))
    let _ = world.spawn((Health { hp: 25 }, Regen { amount: 2 }, Frozen {}))

    world.run_system(heal)
    world.get<Health>(hero) // .Some(Health { hp: 85 })
}
```

Каждый вызов запускает функцию один раз, даже в пустом мире. Система сама
вызывает `each` для обхода сущностей. Встроенное движение запускается через
`world.run_system(hb.movement)` или привычный `world.tick()`.

### Несколько запросов в одной системе

Поставь `@derive(hb.System)` на функцию и перечисли запросы прямо в её
аргументах. Движок не задаёт предел их числа. В [примере с героями](examples/components.blood)
система лечит героев, затем считает суммарное здоровье и число замороженных
сущностей.

```blood
@derive(hb.System)
priv fn update_heroes(
    healing: hb.SystemQuery<(hb.Mut<Health>, Regen), hb.Without<Frozen>>,
    visible: hb.SystemQuery<Health, hb.Or<hb.With<hb.Position>, hb.With<Frozen>>>,
    frozen: hb.SystemQuery<hb.Entity, hb.With<Frozen>>
) -> (i64, u64) {
    healing.each { mut health, regen => health.hp += regen.amount }
    let total: i64 = 0
    visible.each { health => total += health.hp }
    let count: u64 = 0
    frozen.each { _ => count += 1 }
    (total, count)
}
```

Blood сохраняет исходную функцию и при компиляции создаёт для неё
[`update_heroes.system`](src/ecs/derive_system.blood). Передай её в мир.

```blood
let (total, frozen) = world.run_system(update_heroes.system)
```

Запросы, ресурсы и их наборы реализуют `hb.SystemParam`. Пиши их без
`mut` и `move`, а для записи в компонент укажи `hb.Mut<T>` внутри запроса.
Отдельно можно передать один [`mut commands: hb.Commands`](#отложенные-команды-в-blood).
Поддерживаются функции без аргументов и функции с результатом. Системы с
`needs` или `fails` пока не поддерживаются. Каждый `each` освобождает пулы
при выходе, поэтому второй запрос видит здоровье после лечения. Сами запросы
действуют только во время вызова.

### Повторное использование запросов

Если несколько систем используют один набор запросов, его можно вынести
в структуру с `@derive(hb.SystemParam, Copy)`. Поддерживаются также пары и
тройки параметров с `Copy`. Структуры и кортежи можно вкладывать друг в друга.
Функцию с одним таким аргументом можно передать прямо в `world.run_system`
без `@derive(hb.System)`. Примеры есть в [тестах систем](src/ecs/system_tests.blood).

Если ты реализовывал `SystemParam<R>.run` вручную, теперь реализуй
[`SystemParam.bind(context)`](src/ecs/system.blood). Метод возвращает
параметр системы, а функцию вызывает сам мир. Для обобщённой структуры
вида `Stats<T>` с полем `SystemQuery<T>` напиши `impl` вручную, поскольку
Blood 0.0.28 при `@derive` потребует `SystemParam` и от самого компонента `T`.

Для прямого обхода вне системы передай мир в `each` явно.

```blood
let frozen: Vec<hb.Entity> = []
hb.Query<hb.Entity, hb.With<Frozen>> {}.each(world) { e => frozen.push(e) }
```

## Параллельное расписание

`@derive(hb.System)` даёт функции второй способ запуска через `.scheduled()`.
В [примере](examples/schedule.blood) лечение и движение независимы. Удвоение
здоровья ждёт лечения, а остановка ждёт движения.

```blood
let walk = hb.movement.scheduled()
let regen = heal.scheduled()
let schedule = hb.Schedule.new()
    .add(double_health.scheduled().after(regen))
    .add(walk.before(stop.scheduled()))
    .add(regen)
    .add(stop.scheduled())

provide { std.tasks.PoolTasks } {
    schedule.run(mut world)?
}
```

В Blood каждый `add` возвращает новое расписание с расширенным типом.
Это позволяет передавать задачи рабочим потокам без указателей на функции.
В `main` или тесте подключи `PoolTasks`. В вызываемых функциях укажи
`needs { std.tasks.Tasks } fails { hb.ScheduleError }`. Чтобы проверить результат
в одном потоке, запусти пример с `BLOOD_THREADS=1`. Для [TypeScript](web/README.md#schedule)
используй `new Schedule()`, отдельные вызовы `schedule.add(...)` и
`await schedule.run(world)`.

- Система запускается один раз за проход. Расписание можно использовать
  в следующих кадрах и в других мирах. Результаты функций отбрасываются.
- `after` и `before` задают зависимости между системами. Добавь каждую систему
  один раз, в любом порядке. Повтор, пропущенная зависимость или цикл
  прерывают запуск до первого вызова системы.
- Два чтения совместимы. Запись исключает одновременное чтение и запись
  того же типа во всех запросах. Проверки присутствия через `With` и `Without`
  не читают значения. Разные фильтры не разрешают параллельную запись одного типа.
- Как в [исполнителе Bevy](https://github.com/bevyengine/bevy/blob/main/crates/bevy_ecs/src/schedule/executor/multi_threaded.rs),
  очередность задают только явные зависимости. Планировщик проверяет готовые
  системы после каждого завершения. При выборе он отдаёт предпочтение системе,
  блокирующей меньше других готовых систем. Порядок добавления ничего не гарантирует.
- Система с `Commands` работает эксклюзивно на потоке владельца мира.
  Перед следующим параллельным запуском планировщик учитывает новые типы
  компонентов и ресурсов. Пока рабочие потоки активны, структура мира неизменна.
- Нативные потоки получают доступ к объявленным пулам. Для нескольких читателей
  одного типа создаются копии, поскольку обход удерживает пул целиком.
  Запись требует `std.Portable`, чтение
  также требует `std.Clone`. Системы с `std.Pinned`, пользовательскими параметрами
  или неизвестными фильтрами запускаются отдельно на потоке владельца мира.

При ручной реализации `SystemTask.execute` и `Dispatch.invoke` добавь последним
аргументом `mut commands: hb.Commands`. Для систем, которые добавляют команды,
включи `hb.exclusive_access()` в описание доступов. `@derive(hb.System)`
делает это автоматически.

## Запросы

В `Query<D, F>` и `SystemQuery<D, F>` первый параметр задаёт аргументы обработчика,
второй отбирает сущности. Фильтр можно опустить. Внутри `namespace hb` префикс
`hb.` не нужен.

| Запрос | Что получит обработчик |
|---|---|
| `Query<Entity>` | Идентификатор каждой живой сущности, включая пустые |
| `Query<Entity, With<A>>` | Только идентификаторы сущностей с компонентом `A` |
| `Query<Entity, Added<A>>` | Идентификаторы сущностей, которым добавили `A` |
| `Query<Entity, Removed<A>>` | Идентификаторы живых сущностей, у которых сняли `A` |
| `Query<B, Changed<A>>` | Только `B` у сущностей с изменённым `A` |
| `Query<A, Changed<A>>` | Значения изменённых `A` для чтения |
| `Query<A>` | Ссылку на `A` для чтения |
| `Query<Mut<A>>` | Изменяемую ссылку на `A`. Вызов требует `each(mut world)` |
| `Query<(A, Mut<B>), Without<C>>` | `A` для чтения и `B` для изменения у сущностей без `C` |
| `Query<A, (With<B>, Without<C>)>` | `A`, если есть `B` и отсутствует `C` |
| `Query<A, Or<With<B>, With<C>>>` | `A`, если есть хотя бы один из `B` и `C`. При двух совпадениях вызов один |

Фильтры реализуют [трейт QueryRequst](src/ecs/query/filter.blood). Условия
можно вкладывать друг в друга. При каждом `each` запрос заново находит пулы
в переданном мире. `With` и `Without` проверяют биты присутствия без чтения значений.

Можно запросить один компонент или пару разных типов. Для каждого компонента
в паре режим `Mut` выбирается отдельно. Пара одинаковых типов даёт пустой результат.
Пока обработчик держит ссылку на компонент, вложенный запрос может проверять
его наличие, но повторно получить значение из того же пула нельзя.

### Наблюдение за изменениями

`Added<T>`, `Removed<T>` и `Changed<T>` работают во втором параметре
`Query` и `SystemQuery`, в том числе внутри пар условий и `Or`.
Фильтр отбирает строки. Доступ к значению надо запросить явно через
`T` для чтения или `Mut<T>` для записи.

```blood
@derive(hb.System)
priv fn watch(
    joined: hb.SystemQuery<hb.Entity, hb.Added<Health>>,
    updates: hb.SystemQuery<Health, hb.Changed<Health>>,
    lost: hb.SystemQuery<hb.Entity, hb.Removed<Health>>
) -> (u64, i64, u64) {
    let count: u64 = 0
    joined.each { _ => count += 1 }
    let hp: i64 = 0
    updates.each { h => hp += h.hp }
    let removed: u64 = 0
    lost.each { _ => removed += 1 }
    (count, hp, removed)
}
```

У каждой функции с `@derive(hb.System)` своя отметка последнего запуска
в каждом мире. Вызов `world.run_system(watch.system)` и запуск
`watch.scheduled()` используют одну отметку. Первый вызов видит изменения
с момента создания мира или последнего `world.clear_trackers()`.
Для прямого `Query.each`, замыканий и функций без обёртки `.system`
отметку задаёт только `world.clear_trackers()`. Этот метод сдвигает
начало наблюдения сразу для всех систем мира.

- Добавление при `spawn` или `insert` отмечает и `Added`, и `Changed`.
  Замена через `insert` обновляет только отметку `Changed`.
- Выдача строки с `Mut<T>` отмечает `T` как изменённый даже без присваивания.
  Сравнение значений не требуется. Чтение и пропущенные строки отметку не меняют.
- Внутри именованной системы набор строк по фильтрам изменений остаётся
  стабильным до конца вызова. Следующая система видит опубликованные изменения.
  В `Schedule` фильтр `Changed<T>` синхронизируется с записью в `T`.
  Для гарантированного наблюдения после записи укажи `.after(writer)`.
- После `remove` совпадает только `Removed`. Повторная вставка сбрасывает
  отметку удаления. Каждая строка выдаётся один раз за обход. После
  `despawn` старые отметки не переходят новой сущности в том же слоте.

[Пример на Blood](examples/changes.blood) и [пример на TypeScript](web/examples/changes.ts)
показывают одинаковый жизненный цикл компонента.

## Карта проекта

| Где | Что здесь меняем |
|---|---|
| [src/app](src/app/) | Приложение, плагины и порядок стадий |
| [src/ecs](src/ecs/) | [World](src/ecs/world.blood), [Entity](src/ecs/entity.blood), [Component](src/ecs/component.blood) и [Bundle](src/ecs/bundle.blood) |
| [src/ecs/resource.blood](src/ecs/resource.blood) | Ресурсы мира и параметры `Res`, `ResMut` |
| [src/ecs/system.blood](src/ecs/system.blood) | Запуск систем, [@derive(System)](src/ecs/derive_system.blood), параметры и [SystemQuery](src/ecs/query/system_query.blood) |
| [src/ecs/schedule.blood](src/ecs/schedule.blood) | Расписание, [граф зависимостей](src/ecs/schedule_graph.blood) и [доступ к пулам](src/ecs/storage/schedule_access.blood) |
| [src/ecs/query](src/ecs/query/) | [Query и Mut](src/ecs/query/query.blood), [пары компонентов](src/ecs/query/pair.blood) и [фильтры](src/ecs/query/filter.blood) |
| [src/ecs/storage](src/ecs/storage/) | Реестр типов, плотные массивы, разреженные индексы и отдельная фиксированная группа |
| [src/systems](src/systems/) | Системы движка и их компоненты, начиная с [движения](src/systems/motion.blood) |
| [web/src/render.ts](web/src/render.ts) и [Three.js](web/src/three.ts) | Снимок кадра, [системы](web/src/three-systems.ts) и [бэкенд](web/src/three-backend.ts) |
| [web](web/) и [src/web](src/web/) | Пакет TS/JS, примеры и операции с нативными и динамическими компонентами в WASM |
| [examples](examples/) | Небольшие запускаемые программы. Сюда же идут компоненты конкретной игры |
| [benchmarks](benchmarks/) | Замеры основного движка и отдельная [лаборатория хранилищ](benchmarks/storage/README.md) |

Тесты лежат рядом с реализацией в `*_tests.blood`. Разделение папок сохраняет
единый API `hb`. При добавлении кода следуем [принципам разработки](PRINCIPLES.md).

## Как работает World

- **Регистрация.** `@derive(hb.Component)` генерирует реализации трейтов `Component`
  и `Bundle`. Внутри `namespace hb` достаточно `@derive(Component)`.
  Компонент должен владеть данными. `Copy` необязателен.
- **Создание.** `spawn_empty()` создаёт пустую сущность. В `spawn` можно передать
  один компонент, пару, тройку или вложенные кортежи. Значения применяются слева
  направо. Для повторного типа остаётся последнее значение. Число слотов ограничено
  `std.BitSet.MAX_BITS` (2³⁰ в Blood 0.0.28).
- **Доступ.** `insert` добавляет или заменяет компонент. `get<T>` возвращает
  принадлежащую вызывающему коду копию в `Option<T>` и требует `std.Clone`.
  `remove<T>` отдаёт само значение. `despawn` удаляет все компоненты и освобождает слот.
  Идентификаторы локальны для мира. Поколение защищает от обращения к удалённой сущности.
- **Запрос.** `world.each<A, B>` сокращает вызов `Query<(Mut<A>, B)> {}.each(mut world)`.
  Первый запрос к свободной паре выравнивает
  общие строки в начале двух массивов. После структурных изменений следующий
  запрос перестраивает группу. Пересекающиеся пары используют разреженный индекс.
  Порядок обхода может меняться.
- **Время жизни.** `World` — линейный тип. Сразу после создания пиши
  `defer hb.World.close(move world)`. Движок использует проверяемые дескрипторы
  [std.hot](https://github.com/anomalyco/blood/blob/v0.0.28/std/hot.blood) для пулов
  и освобождает их при закрытии. Мир привязан к потоку создания. Поиск пула
  линейный по числу зарегистрированных типов и выполняется вне цикла по сущностям.

Веб-мир и нативный мир используют общий код сущностей и пулов. Веб-мир
хранит три нативных 3D-компонента в типизированных пулах и динамические схемы
в отдельных столбцах. Редактор и
встроенный рендерер пока в планах.

## Подключение из отдельного пакета

При локальной разработке движок и игру можно включить в общий Blood workspace.
Перенеси `toolchain` из манифеста движка в корневой `workspace.blood`.
В `engine/package.blood` замени `entry: "hb.main"` на `src: "src"`. Так в
зависимость войдёт только библиотека. Подключать `PoolTasks` в приложении
должна точка входа игры. Blood запрещает это примерам внутри зависимости.
Если папки называются `engine` и `game`, рабочая конфигурация выглядит так.

```blood
// workspace.blood
Workspace { members: ["engine", "game"], toolchain: "0.0.28" }
```

```blood
// game/package.blood
Package { name: "game", entry: "game.main", deps: [Dep { name: "hb" }] }
```

В коде игры укажи `namespace game`, затем запускай `blood run game.main`.
Для примеров внутри репозитория переезд в workspace не требуется.

## Проверка

```sh
blood check
blood test --engine native
blood lint
blood build
```

[Команды замеров и их ограничения](benchmarks/README.md).
