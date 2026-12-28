# Лунная лавка / Lunar Shop

Проект игры на Unity. Целевое поведение и оформление зафиксированы в трёх запускаемых HTML-прототипах.

## Разработчику Unity: начать здесь

> **[СТАРТ — пошаговый план реализации, импорт материалов и критерии проверки](handoff/lunar-shop/СТАРТ.md)**
>
> **[Весь раздел передачи проекта](handoff/lunar-shop/)** — документация, исходные материалы и проверки находятся в этом репозитории.

1. Обнови локальную копию ветки `main`. Открой корень проекта в [Unity 2022.3.62f3](ProjectSettings/ProjectVersion.txt), затем [SampleScene](Assets/Scenes/SampleScene.unity).
2. Открой один из HTML-прототипов из локальной папки `handoff/lunar-shop` в Chrome: [обычный старт](handoff/lunar-shop/prototype.html), [полный склад](handoff/lunar-shop/prototype-stocked.html), [всё открыто](handoff/lunar-shop/prototype-unlocked.html). Они показывают, как должна работать и выглядеть игра. Скачивать отдельно материалы не нужно.
3. Следуй порядку из [СТАРТ.md](handoff/lunar-shop/СТАРТ.md): модель данных и инвентарь → заказы и прогресс → сад → производство → развитие и торговля → окна и сохранения.
4. Импортируй графику, шрифты и необходимые звуки по документации. Сверяй поведение Unity с эталонными HTML и критериями приёмки.

### Документация и материалы

| Что нужно | Где находится |
|---|---|
| Общая инструкция по реализации | [UNITY-HANDOFF.md](handoff/lunar-shop/UNITY-HANDOFF.md) |
| Заказы, репутация, открытия и сюжет | [UNITY-ORDERS.md](handoff/lunar-shop/UNITY-ORDERS.md) |
| Сад, производство, склад, торговля и улучшения | [UNITY-PRODUCTION.md](handoff/lunar-shop/UNITY-PRODUCTION.md) |
| Меню, навигация, сохранения, офлайн-прогресс и критерии приёмки | [UNITY-STATE-AND-TESTS.md](handoff/lunar-shop/UNITY-STATE-AND-TESTS.md) |
| Предметы, составы, цены, времена, стартовые состояния | [UNITY-DATA.json](handoff/lunar-shop/UNITY-DATA.json) |
| Привязка графики к экранам и состояниям | [ASSETS.md](handoff/lunar-shop/ASSETS.md) |
| Исходная графика, шрифты и звук | [Спрайты](handoff/lunar-shop/Спрайты/) · [Шрифты](handoff/lunar-shop/Шрифты/) · [Звуки](handoff/lunar-shop/Звуки/) |
| Геймдизайн и баланс | [GAME-DESIGN.md](handoff/lunar-shop/GAME-DESIGN.md) |
| Автоматические проверки прототипа | [checks](handoff/lunar-shop/checks/) · [как запустить](handoff/lunar-shop/СТАРТ.md#автоматическая-сверка-html) |

Эталонные HTML, данные и инструкции актуализированы 28.12.2026. Прототип проверен по обоим маршрутам до финала. Перенос в Unity и проверка целевой сборки — отдельная задача разработчика: имеющаяся сцена не является завершённой реализацией.
