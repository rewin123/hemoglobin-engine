# Hemoglobin Engine для TypeScript и JavaScript

Компоненты регистрируются в работающем мире по мере использования. Они хранятся
в WebAssembly. Системы на TS и JS можно запускать по одной, через `Schedule` или `App`. Чтобы
добавить новый компонент, достаточно изменить код игры.

## Редактор Blood в браузере

[Открыть исходники демо](examples/showcase/) · [Справочник компилятора](compiler/README.md) · [Векторы](../docs/vectors-ts.md) · [Иерархии](../docs/showcase/hierarchy.md)

Для статического сайта достаточно готовых каталогов `dist/`, `compiler/`
и `examples/showcase/`. Откройте `examples/showcase/index.html` по HTTP.
Для своего CDN разместите каталоги на нём и укажите в import map абсолютные
URL своих файлов. Сервер должен разрешать CORS для домена игры и отдавать
модули JS и MJS как `text/javascript`, WASM как `application/wasm`.
Модули WASM загружаются относительно импортирующего модуля.
Для отдельной статической публикации после `npm run build` выполните
`node tools/showcase.mjs /путь/к/пустому/каталогу` из web. Скопируйте
содержимое каталога на хостинг. Все ссылки работают и из подкаталога.
[Открыть опубликованное демо](https://hemoglobin-engine.aloftlens128.chatgpt.site/).

Сцене Cloud Quarry нужен WebGL 2. В Murmuration выберите Edit Blood,
20× flight и Compile & run для ускорения стаи. В Metro Tide кнопка Meteor
запускает метеор. На станции Low Orbit выберите Breach, Seal airlock,
Mods и Rapid Patch. Шкала у пробоины покажет восстановление давления.

Так выглядит минимальный HTML в корне статического пакета.

```html
<script type="importmap">
{
  "imports": {
    "hemoglobin-engine": "./dist/index.js",
    "hemoglobin-engine/compiler": "./compiler/index.js"
  }
}
</script>
<script type="module">
import { createWorld, Transform, LinearVelocity, bloodSystem } from "hemoglobin-engine"
import { loadCompiler } from "hemoglobin-engine/compiler"

const cc = await loadCompiler()
const fly = cc.compile(`
@derive(System)
pub fn fly(birds: Query<(Mut<Transform>, LinearVelocity)>, dt: f32) {
    birds.each { mut p, v => p.translation += v * dt }
}`)

const world = await createWorld()
const bird = world.spawn(Transform(), LinearVelocity({ x: 2 }))
world.runSystem(bloodSystem(fly, { Transform, LinearVelocity }, () => [0.5]))
console.log(world.get(bird, Transform).x) // 1
world.close()
</script>
```

`bloodSystem` также принимает результат `cc.compileQueries(source)` для
нескольких запросов. Обычный мир выбирает совпавшие сущности для каждого
цикла, копирует их в отдельную память и принимает назад изменяемые
колонки. Доступы видны `Schedule`. Пример нескольких запросов с разными
наборами сущностей есть [в тесте](test/blood.test.mjs).

Для фиксированного набора строк используйте `new BloodGroup(count, fly)`.
Заполните колонки через `group.data("Transform")` и
`group.data("LinearVelocity")`. Числовые значения хранятся подряд по строкам,
начальное содержимое нулевое. Кватернион и масштаб заполняйте явно.
`group.step(dt)` работает прямо с этими колонками в памяти WASM.
`group.replace(cc.compile(nextSource))` проверяет сигнатуру и меняет
реализацию с сохранением массивов. После завершения вызовите `group.close()`.

Включить автоматическое вычисление мировых матриц можно через
`app.add(HierarchyPlugin)`. Создайте потомка с `ChildOf(parent)` и его
локальным `Transform`. В `PostUpdate` появится `GlobalTransform`.
Из каталога web запустите `node examples/hierarchy.ts` в Node.js с поддержкой TS.
Для упаковки демо в автономный HTML после сборки выполните
`node tools/offline.mjs /tmp/Hemoglobin-Showcase.html`.

## Запуск готового пакета

Установи локальный архив в проект с ES-модулями. У пакета нет зависимостей
времени выполнения. Для запуска достаточно обычного JavaScript или
TypeScript. Декораторы, плагины компилятора и отдельный сборщик не нужны.

```sh
npm install ./hemoglobin-engine-0.9.0.tgz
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
import {
    App, Commands, Mut, Query, Res, ResMut, Startup, Update,
    component, f32, plugin, resource, system, u32,
} from "hemoglobin-engine"

const Race = resource({ distance: f32(0), laps: u32(0) })
const Speed = resource({ value: f32 })
const Position = component({ x: f32(0) })

const setupScene = system(Commands, commands => {
    commands.spawn(Position())
})

const move = system({
    cars: Query(Mut(Position)),
    speed: Res(Speed),
    race: ResMut(Race),
}, ({ cars, speed, race }) => {
    for (const [pos] of cars) pos.x += speed.value
    race.distance += speed.value
})

const SpeedPlugin = plugin((app, value: number) => {
    app.addResource(Speed({ value }))
})

const FlightPlugin = plugin(app => {
    app.addResource(Race())
    app.add(SpeedPlugin(3))
    app.addSystem(Startup, setupScene)
    app.addSystem(Update, move)
})

const app = await App.new()
try {
    app.add(FlightPlugin)
    await app.update()
    await app.update()
    console.log(app.world.getResource(Race)) // { distance: 6, laps: 0 }
} finally {
    app.close()
}
```

`plugin(app => …)` создаёт плагин, который можно передать прямо в `app.add`.
Если после `app` указать параметры, получится фабрика. Каждое объявление
`plugin` имеет собственный ключ. При повторном добавлении в тот же `App`
используются настройки первого экземпляра. Плагины на классах и объекты
с `build(app)` по-прежнему поддерживаются.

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

С [рендером](#threejs-и-ecs) после Last выполняются `Extract`, `Render` и `Present`.
Каждая стадия использует [Schedule](#schedule). В одной стадии можно связать
системы из разных плагинов через `before` и `after` и запускать независимые
системы в Worker. Все зависимости проверяются до первого вызова систем.
До завершения кадра мир занят. При сбое системы успешно завершённые стадии
запуска сохраняются, следующий вызов повторяет незавершённую стадию запуска.

[Пример с двумя плагинами](examples/app.ts) и [игровой цикл на Canvas](examples/orbits.js).

## Ресурсы и команды

Ресурс хранит одно значение на мир и доступен всем его системам по типу.
Он не занимает слот сущности и не попадает в `Query`. Два объявления
`resource` с одинаковой схемой создают независимые типы. В веб-версии
ресурсы принадлежат JS-объекту `World` и используют ту же проверку плоских
скалярных данных, что и компоненты. При закрытии мира они освобождаются.

| Вызов | Результат |
|---|---|
| `app.addResource(Race())` | Добавляет или заменяет ресурс при сборке приложения |
| `world.insertResource(Race({ laps: 1 }))` | Добавляет или заменяет ресурс между запусками систем |
| `world.hasResource(Race)` | Проверяет наличие значения |
| `world.getResource(Race)` | Возвращает неизменяемый снимок или `undefined` |
| `world.removeResource(Race)` | Удаляет ресурс и возвращает прежний снимок или `undefined` |

В системе укажи `Res(Race)` для чтения или `ResMut(Race)` для записи.
Оба варианта дают один объект с полями. Их можно сочетать с любым числом
запросов в позиционной или именованной форме. Если ресурс отсутствует,
система сообщит об ошибке до вызова функции. Изменяемый ресурс запрашивай
один раз. При исключении или ошибке в данных система отклоняет изменения
и отбрасывает накопленные команды.

`Schedule` допускает параллельное чтение. Запись исключает одновременный
доступ к этому же ресурсу. Если нужен конкретный порядок, укажи `after`
или `before`. В Worker передаётся копия данных. После успешного завершения
изменения `ResMut` публикуются вместе с изменениями компонентов.

Для структурных изменений из системы есть параметр `Commands`. Его методы
`spawn(...items)`, `insert(entity, ...items)`, `remove(entity, type)` и
`despawn(entity)` ставят операции в очередь. Они применяются в порядке
вызова после успешного завершения системы и до запуска зависимых систем.
`commands.spawn` ничего не возвращает. Получить созданные сущности можно
запросом в следующей системе. Системы с `Commands` выполняются эксклюзивно
в потоке владельца мира.

```ts
const car = bundle((x: number) => [Position({ x }), Velocity({ dx: 1 })])
const spawnTrack = system({ commands: Commands }, ({ commands }) => {
    commands.spawn(car(0))
    commands.spawn(car(10))
})
```

`bundle` объединяет компоненты и другие наборы. Такой набор можно передать
и в `world.spawn`. См. [небольшой запускаемый пример](examples/resources.ts)
и [плагин игры](examples/solar/game.js) с отдельными системами движения,
столкновений и камеры.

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

## Нативные компоненты Blood

```ts
import { createWorld, DeltaTime, Transform, LinearVelocity, LinearRotation, linearMotion } from "hemoglobin-engine"

const world = await createWorld()
try {
    const ship = world.spawn(
        Transform({ translation: { y: 1 }, scale: { x: 2 } }),
        LinearVelocity({ z: -8 }),
        LinearRotation({ y: 1 }),
    )
    world.insertResource(DeltaTime({ seconds: 0.5 }))
    world.runSystem(linearMotion)
    const pose = world.get(ship, Transform)!
    console.log(pose.translation.z, pose.rotation.y) // -4, ~0.2474
} finally {
    world.close()
}
```

Координаты и масштабы имеют тип `Vec3`. Локальный поворот задан кватернионом
`Quat` в порядке x, y, z, w. При записи кватернион нормализуется, нулевой
кватернион отклоняется. Для позиции работают обе записи `pose.x` и
`pose.translation.x`. Для масштаба доступны `sx/sy/sz`, для поворота —
`qx/qy/qz/qw` и углы Эйлера `rx/ry/rz` в радианах XYZ. Углы вычисляются из
кватерниона, поэтому после полного оборота значение может вернуться к нулю.
Можно по-прежнему создавать `Transform({ x: 1, ry: 0.3 })`.

`LinearVelocity({ x, y, z })` задаёт скорость по осям родителя в единицах
за секунду. Имя `LinearVolcity` ссылается на тот же тип. Вектор
`LinearRotation({ x, y, z })` задаёт локальную ось и скорость в радианах за
секунду. Можно задавать только одну скорость. У сущности должен быть `Transform`.
Система пропускает неположительный шаг. Добавь ресурс `DeltaTime` и обновляй
его перед кадром. Для [примера с App](examples/transform.ts) достаточно
`app.addSystem(Update, linearMotion.after(accelerate))`. Система объявляет
доступы расписанию, выполняет один вызов WASM в потоке мира и не передаёт
строки через JS. Вызов `.inWorker()` для неё недоступен.

В своей JS-системе используй обычные `Query(Mut(Transform), LinearVelocity)`
и фильтры. При локальном обходе адаптер получает индексы сущностей и читает
посещённые записи прямо из памяти WASM. Снимки строк остаются независимыми
JS-объектами. Правки `Mut` проверяются перед публикацией и записываются в
тот же пул. Для отслеживания изменений Blood получает номера затронутых
слотов. Целиком копировать столбец значений не нужно. При явном выносе
пользовательской системы в Worker передаются копии выбранных строк.
Собственная схема `component({ x: f32, y: f32, z: f32 })` остаётся отдельным
типом, даже если все поля совпадают с `LinearVelocity`.

## Three.js и ECS

Для обеих игр нужен браузер с WebGL 2. В каталоге `web/` выполни
`npm ci`, `npm run build` и `python3 -m http.server 3000 --bind 127.0.0.1`.

### Penguin Drift

[Начни спуск](http://127.0.0.1:3000/examples/penguin-drift/) и собери стаю.
Зелёные числа показывают, сколько друзей можно подобрать. Снежные стены
разлетаются от удара, а красные барьеры отнимают часть стаи. Жёлтые трамплины
подбрасывают пингвинов автоматически. Результат заезда равен числу пингвинов,
добравшихся до океана. Лучший результат сохраняется в браузере.

Рули стрелками, A/D или мышью с зажатой кнопкой. Пробел отвечает за прыжок,
Esc и P за паузу. На телефоне перетаскивай палец по экрану и нажимай стрелку
внизу справа для прыжка.

[DriftPlugin](examples/penguin-drift/game.js) использует ресурсы `Input` и `Run`.
Система `steer` обновляет движение лидера. Следом `gates` добавляет и убирает
спутников через `Commands`. Система `flock` видит обновлённый состав и ищет
соседей в пространственной сетке. [Тесты](test/penguin-drift.test.mjs)
проверяют заезд на 576 пингвинов, столкновения, паузу и повторный старт без WebGL.

[Система отрисовки](examples/penguin-drift/main.js) подключает `ThreeRenderPlugin`
и работает с его сценой и камерой. [Стая](examples/penguin-drift/piste.js)
использует общую геометрию и матрицы экземпляров. Все модели и пейзаж создаются
в коде. Для интерфейса использован [Nunito](examples/penguin-drift/Nunito-OFL.txt),
для логотипа — [Lilita One](examples/penguin-drift/Lilita-OFL.txt).

### Солнечный пролёт

Открой [игру](http://127.0.0.1:3000/examples/solar/).
Страница использует import map с локальным Three.js. Веди корабль стрелками,
клавишами A и D или пальцем по экрану. Пробел запускает заезд и переключает паузу.
Кольца подряд повышают множитель до пяти. Три удара заканчивают заезд.

[Правила игры](examples/solar/game.js) работают и в Node.js без графики.
[Визуальная часть](examples/solar/main.js) использует камеру и свет из ECS,
собственные [модели и частицы](examples/solar/models.js), [шейдеры неба и трассы](examples/solar/landscape.js).
Всё рисуется на главном потоке. На нативном Blood этого бэкенда нет.

### Подключение в своей игре

Основной модуль работает без Three.js. Для `hemoglobin-engine/three` установи
совместимую версию библиотеки. В TypeScript добавь и её типы.

```sh
npm install three@0.188.0
npm install -D @types/three@0.188.0
```

[Полный пример](examples/three.ts) создаёт вращающийся объект с пользовательским
компонентом `Spin`. Ниже тот же принцип для одного кадра. Задай холсту размер в CSS.

```ts
import { App, Render, Transform, system } from "hemoglobin-engine"
import { THREE, ThreeRenderPlugin, ThreeSync, getThree, getThreeSystems } from "hemoglobin-engine/three"

const app = await App.new()
app.add(ThreeRenderPlugin({ canvas: document.querySelector("canvas")! }))
const three = getThree(app)
const hero = app.world.spawn(Transform({ x: 0.5 }), ThreeSync({ rotation: false }))
const cube = three.attach(hero, new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshNormalMaterial()))
three.scene.background = new THREE.Color(0x17152d)

app.addSystem(Render, system(() => {
    cube.rotation.y = 0.6
}).after(getThreeSystems(app).transforms))

three.onDispose(() => {
    cube.geometry.dispose()
    cube.material.dispose()
})
await app.run()
// Когда приложение больше не нужно, вызови app.close().
```

`THREE` реэкспортирует установленный модуль `three`. В `getThree(app)` доступны
сами `WebGLRenderer`, `Scene` и `Camera`. Можно передать свои экземпляры при
установке плагина или настроить конструктор через `parameters`. Добавляй
произвольные деревья через `scene.add`, используй `ShaderMaterial`, `InstancedMesh`,
`Raycaster` и аддоны из `three/addons/...`. Для постобработки замени вызов
отрисовки на `three.draw = () => composer.render()`. Методы `draw` и `render`
могут возвращать Promise, приложение дождётся его до завершения кадра.

### Управление системами

После `Last` идут три стадии. `Extract` собирает полный снимок данных из WASM
для рендерера. `Render` синхронизирует объекты и запускает пользовательские
системы. `Present` вызывает бэкенд. Меняй компоненты сцены до `Extract`, чтобы
изменения попали в текущий кадр. В `Render` доступен `getRenderFrame(app)`.

| Ключ в `getThreeSystems(app)` | Действие по умолчанию |
|---|---|
| `objects` | Создаёт объекты по `Mesh` и `Material`, сохраняет их между кадрами |
| `cameras` | Выбирает активную перспективную `Camera` с наибольшим `priority`. Угол `fov` в градусах |
| `lights` | Применяет `Light` с `LightKind.Ambient`, `Directional`, `Point` или `Spot`. Направленные источники смотрят вдоль локальной оси −Z |
| `transforms` | Применяет позицию, кватернион и масштаб из локальной `Transform` |
| `visibility` | Копирует `Visibility.visible` |
| `resize` | При `autoResize` учитывает CSS-размер и `pixelRatio`. Можно передать `onResize` или вызвать `three.resize(w, h, ratio)` вручную |

- Укажи `systems: { cameras: false, transforms: mySystem }` в `ThreeRenderPlugin`,
  чтобы отключить выбор камеры и заменить синхронизацию трансформаций своей
  системой. При `systems: false` остаётся только отрисовка. Отдельно подключить
  системы можно через `ThreeSystemsPlugin()` до первого кадра.
- В `Render` ставь свои системы до или после включённых систем через `before`
  и `after`. Для работы с общими JS-объектами задай порядок явно. Планировщик
  автоматически видит только доступы к компонентам в запросах.
- `ThreeSync` управляет отдельной сущностью. Любое из полей `position`,
  `rotation`, `scale` и `visibility` можно выставить в `false`. Без соответствующего
  компонента движок вообще не записывает это свойство.
- Для привязки своего объекта есть `three.attach(entity, object)`, `getObject` и
  `detach`. Существующий родитель сохраняется. На сущность приходится один
  корневой объект. Вложенность дерева Three.js не ограничена. При удалении
  сущности привязка снимается на следующем кадре, при совпадении индексов
  разные поколения сущности различаются.
- Для автоматического создания задай `three.geometries.set(1, geometry)`,
  `three.materials.set(2, material)` и создай сущность с `Mesh({ id: 1 })` и
  `Material({ id: 2 })`. Без `Material` используется ключ 0. Объект появляется,
  когда оба ресурса доступны. Альтернатива для загруженных моделей и групп —
  `three.createObject = (entity, meshId, materialId) => ...`. Она имеет приоритет
  над таблицами ресурсов. Явная привязка имеет приоритет над фабрикой.
- При снятии привязки вызывается `releaseObject(object, entity)`. Общие геометрии,
  материалы, текстуры, пользовательские объекты и переданный извне рендерер
  принадлежат игре. Их очистку можно зарегистрировать через `three.onDispose(fn)`.
  При переданном рендерере авторазмер по умолчанию выключен.

### Замена бэкенда

`ThreeRenderPlugin` автоматически подключает `RenderPlugin()`. Его можно поставить
самостоятельно для другого бэкенда. До запуска или между кадрами с установленным
плагином вызови `setRenderBackend` из основного модуля.

```ts
setRenderBackend(app, {
    render(frame) {
        for (const [entity, mesh] of frame.meshes) {
            console.log(frame.index, mesh.id, frame.transforms.get(entity))
        }
    },
})
```

При переключении вызывается `dispose()` предыдущего бэкенда. `undefined`
отключает вывод. Сущности и системы симуляции остаются в мире. Встроенные
системы Three.js пропускают кадр, пока активен другой бэкенд. Собственные
системы, использующие API Three.js, при переключении должны проверить
`getRenderBackend(app) instanceof ThreeBackend`. Ресурсы GPU, произвольные
объекты Three.js и пользовательские шейдеры остаются специфичными для бэкенда.

## Компоненты

Вызов `component({ hp: i32(100), active: bool(true) })` задаёт значения по
умолчанию. Поля без начального значения, например `hp: i32`, обязательны.
Эти же правила действуют для `resource`. Начиная с 0.7 дескрипторы
`i32`, `f32`, `bool` и остальные стали вызываемыми функциями. В самой
`schema` по-прежнему хранятся строковые коды, например `"i32"`.

У `component` есть необязательный второй аргумент с начальными значениями
всех полей. Например, `const Size = component({ width: f32, height: f32 }, { width: 1, height: 1 })`
позволяет писать `Size()` или `Size({ width: 2 })`.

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
одноимённые типы Blood. Подбор сущностей выполняется в WASM. Адаптер
передаёт значения динамических компонентных схем пакетами. Нативные пулы
доступны через короткоживущие представления памяти. Файлы [bridge](bridge/)
открывают адаптеру адреса массивов Blood только в сборке веб-модуля. Для массового доступа используй запросы вместо
вызова `get` на каждой строке.

Для сборки нужны Node.js, npm, Blood 0.0.28, Clang с целью wasm32 и wasm-ld.
Можно указать пути в `WASM_CC` и `BLOOD_WASM_LD`. Из каталога `web/` выполни

```sh
npm ci
npm test
node examples/health.ts
node examples/resources.ts
node examples/app.ts
node examples/changes.ts
node examples/transform.ts
node examples/schedule.js
npm pack
```

`npm test` собирает WASM и ES-модули, проверяет типы и запускает тесты
с настоящим движком в Node.js. Для сборки без тестов есть `npm run build`.
