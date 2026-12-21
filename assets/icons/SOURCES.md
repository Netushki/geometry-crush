# Источники и лицензия

Изображения Geometry Dash принадлежат RobTop Games.

Текстуры и данные анимаций получены из [gavatar](https://github.com/Supernova3339/gavatar/tree/df2023cd6360851b1c2058add6a3cfc4e579e99f), коммит `df2023cd6360851b1c2058add6a3cfc4e579e99f`. Автор gavatar — Supernova3339 / Supernova Software, LLC. Лицензия сохранена в [gavatar-LICENSE.txt](gavatar-LICENSE.txt). Проект gavatar указывает GDBrowser / Colon как источник подхода к отрисовке иконок.

В состав игры входят готовые материалы 1199 иконок восьми форм и их анимационные данные. Материалы встроены в `material-*.js` в формате lossless WebP, чтобы игра работала и при прямом открытии `index.html`. Цветовые каналы материала используются для раскраски шейдером.

Параметры движения и появления сверены с кодом [меню GD 2.2091](https://gd.tcbot.pro/2.2091/win/GeometryDash.exe/broma/fn/MenuGameLayer::resetPlayer) и [механикой прыжка](https://gd.tcbot.pro/2.2091/win/GeometryDash.exe/broma/fn/PlayerObject::updateJump).

Поворот корабля использует направление перемещения и сглаживание по подходу [PlayerObject::updateShipRotation](https://gd.tcbot.pro/2.2091/win/GeometryDash.exe/broma/fn/PlayerObject::updateShipRotation). Случайные решения о тяге сверены с [MenuGameLayer::tryJump](https://gd.tcbot.pro/2.2091/win/GeometryDash.exe/broma/fn/MenuGameLayer::tryJump). Нижняя граница фонового полёта предотвращает частые касания пола, сохраняя чередование подъёма и снижения.

The scene picker includes 59 backgrounds and 22 grounds from the installed Geometry Dash resources (`game_bg_*` and `groundSquare_*`). The original project images remain the default scene.

Menu music (`assets/audio/menuLoop.mp3`) is the menu loop distributed with the installed copy of Geometry Dash by RobTop Games (`Resources/menuLoop.mp3`).

The record notification uses the Geometry Dash achievement sound (`Resources/achievement_01.ogg`), converted to `assets/audio/achievement.mp3` for browser playback.

[Pusab](https://www.fontsquirrel.com/fonts/pusab) is by Ryoichi Tsunekawa / Flat-it. The local webfont is `assets/fonts/pusab.woff`; its license is preserved in `assets/fonts/Flat-it-License.txt`.
