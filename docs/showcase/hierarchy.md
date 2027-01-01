# Связи и мировые координаты

В [Cloud Quarry](voxel.md) при взмахе кирки меняется локальный поворот
запястья. Пальцы, рукоятка и лезвие получают свои мировые матрицы
из общей иерархии через `ChildOf` и `GlobalTransform`. [Код кисти и
инструмента](../../web/examples/showcase/voxel.js) использует тот же механизм,
что и короткий пример ниже с вращающейся ступицей и четырьмя лопастями.
При повороте сохраняются радиус и симметрия лопастей.

```ts
import { createWorld, Transform, ChildOf, GlobalTransform, propagateTransforms } from "hemoglobin-engine"

const world = await createWorld()
const hub = world.spawn(Transform())
const blades = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([x, y]) =>
    world.spawn(Transform({ x, y }), ChildOf(hub)))

world.insert(hub, Transform({ rz: Math.PI / 2 }))
world.runSystem(propagateTransforms)
for (const blade of blades) {
    const g = world.get(blade, GlobalTransform)!
    console.log(g.x, g.y)
}
world.close()
```

В Blood для того же прохода достаточно обычного мира.

```blood
let world = hb.World.new()
defer hb.World.close(move world)
let hub = world.spawn(hb.Transform { rotation: hb.Quat { z: 0.70710678, w: 0.70710678 } })
let blade = world.spawn((hb.Transform.from_xyz(1.0, 0.0, 0.0), hb.ChildOf { parent: hub }))
world.update_global_transforms()
let .Some(g) = world.get<hb.GlobalTransform>(blade) else { return }
assert (g.translation.y - 1.0).abs() < 0.00001
```

## Операции

| Действие | Blood | TypeScript |
|---|---|---|
| Добавить связь при создании | `ChildOf { parent: hub }` или `Parent { entity: hub }` | `ChildOf(hub)` или `Parent(hub)` |
| Изменить связь | `world.set_parent(blade, hub)` | `world.setParent(blade, hub)` |
| Узнать родителя | `world.parent(blade)` | `world.parent(blade)` |
| Получить снимок детей | `world.children(hub)` | `world.children(hub)` |
| Убрать связь | `world.remove_parent(blade)` | `world.removeParent(blade)` |
| Получить мировую точку | `g.transform_point(point)` | `transformPoint(g, point)` |
| Подключить к App | `app.add(hb.HierarchyPlugin {})` | `app.add(HierarchyPlugin)` |

У ребёнка один `ChildOf` или ни одного. Мир поддерживает `Children` в порядке
прикрепления. При удалении последнего ребёнка обратный компонент исчезает.
В Blood запрос читает поля `ChildOf.parent` и `Children.entities`. В веб-таблицах
хранятся `ChildOf.parentIndex` и `Children.count`. Для получения полных дескрипторов
используй `world.parent` и `world.children`. Числовой индекс может использоваться
повторно. В Blood дескрипторы действуют только внутри своего мира.

Обе стороны доступны для чтения и фильтров. Запись через `Mut` запрещена.
В Blood такой запрос не посещает строк, в TS `Mut` отклоняет его сразу.
Вставка `ChildOf` через `world.insert` вызывает ту же проверку, что и смена
родителя. Цикл, ссылка на себя или устаревший дескриптор возвращают `false`
и сохраняют прежнюю связь. Повторная установка той же связи успешна.
Внутри систем одноимённые методы `Commands` ставят изменения в очередь.
Недействительная связь при создании оставляет сущность без родителя.

Переподчинение сохраняет локальные координаты. `despawn` отвязывает прямых
детей, сохраняя их поддеревья. Для группировки подходит узел без `Transform`.
Он передаёт матрицу предка дальше, сам не получает `GlobalTransform`.
Снятие `Transform` убирает мировую матрицу при следующем проходе.

## Математика и порядок кадра

В `App` плагин регистрирует `propagate_transforms` / `propagateTransforms`
в `PostUpdate`. Движение можно оставить в `Update`. Внутри одной стадии укажи
зависимость явно. Изменения в `Last` попадут в мировые координаты на следующем
проходе. Без плагина момент вычисления выбирает игра.

Обход без рекурсии вычисляет `global = parentGlobal × translation × rotation × scale`.
Поворот задаётся единичным кватернионом. Четыре столбца по три числа сохраняют
сдвиг от сочетания поворота и неравномерного масштаба. В Blood это
`x_axis, y_axis, z_axis, translation`. В TS это `xx, xy, xz`, `yx, yy, yz`,
`zx, zy, zz` и `x, y, z`. Браузерный проход вычисляет матрицы в JS и записывает
изменённые строки в WASM одним пакетом. Обе реализации оставляют неизменные
матрицы за пределами `Changed<GlobalTransform>`.

Three.js читает `frame.globalTransforms`, при отсутствии матрицы применяет
локальный `Transform`. При сдвиге автоматическая сборка матрицы Three.js
временно отключается. При отключении отдельных каналов через `ThreeSync`
применяются только разрешённые составляющие разложения. Точный сдвиг требует
всех трёх каналов.

## Проверка

[Пример Blood](../../examples/hierarchy.blood) и [пример TS](../../web/examples/hierarchy.ts)
двигают машину и вычисляют мировое положение фары. После половины секунды
координата X равна 13.

```sh
blood run hb.hierarchy_example.main
cd web
npm run build
node examples/hierarchy.ts
node --test test/hierarchy.test.mjs
```

Проверки покрывают цепочку из 1025 узлов, обратный порядок создания, переподчинение,
отклонение цикла, удаление, повторное использование слота, целый оборот мельницы
и матрицы вложенной сцены Three.js.
