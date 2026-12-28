# Лунная лавка / Lunar Shop

Проект игры на Unity. Целевое поведение и оформление зафиксированы в трёх HTML-прототипах.

## Для реализации в Unity

- [План реализации, импорт материалов и критерии проверки](handoff/lunar-shop/СТАРТ.md).
- [Документация и исходные материалы](handoff/lunar-shop/).

### Порядок реализации

1. Актуальная ветка `main`, [Unity 2022.3.62f3](ProjectSettings/ProjectVersion.txt), сцена [SampleScene](Assets/Scenes/SampleScene.unity).
2. Сверка с HTML-прототипами из локальной папки `handoff/lunar-shop`: [обычный старт](handoff/lunar-shop/prototype.html), [полный склад](handoff/lunar-shop/prototype-stocked.html), [всё открыто](handoff/lunar-shop/prototype-unlocked.html).
3. Реализация механик согласно [плану](handoff/lunar-shop/СТАРТ.md): модель данных и инвентарь → заказы и прогресс → сад → производство → развитие и торговля → окна и сохранения.
4. Импорт графики, шрифтов и звуков; проверка соответствия Unity-сборки эталонным HTML и критериям приёмки.

### Документация и материалы

| Раздел | Файлы |
|---|---|
| Общая инструкция по реализации | [UNITY-HANDOFF.md](handoff/lunar-shop/UNITY-HANDOFF.md) |
| Заказы, репутация, открытия и сюжет | [UNITY-ORDERS.md](handoff/lunar-shop/UNITY-ORDERS.md) |
| Сад, производство, склад, торговля и улучшения | [UNITY-PRODUCTION.md](handoff/lunar-shop/UNITY-PRODUCTION.md) |
| Меню, навигация, сохранения, офлайн-прогресс и критерии приёмки | [UNITY-STATE-AND-TESTS.md](handoff/lunar-shop/UNITY-STATE-AND-TESTS.md) |
| Предметы, составы, цены, времена, стартовые состояния | [UNITY-DATA.json](handoff/lunar-shop/UNITY-DATA.json) |
| Привязка графики к экранам и состояниям | [ASSETS.md](handoff/lunar-shop/ASSETS.md) |
| Исходная графика, шрифты и звук | [Спрайты](handoff/lunar-shop/Спрайты/) · [Шрифты](handoff/lunar-shop/Шрифты/) · [Звуки](handoff/lunar-shop/Звуки/) |
| Геймдизайн и баланс | [GAME-DESIGN.md](handoff/lunar-shop/GAME-DESIGN.md) |
| Автоматические проверки прототипа | [checks](handoff/lunar-shop/checks/) · [Запуск проверок](handoff/lunar-shop/СТАРТ.md#автоматическая-сверка-html) |

Эталонные HTML, данные и инструкции актуализированы 28.12.2026. Прототип проверен по обоим маршрутам до финала. Реализация и проверка целевой Unity-сборки ещё не завершены.
