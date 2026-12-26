# WoW Menus

Touch buttons for the menus of World of Warcraft (keys of WoW Forever), alone or beside YouTube.

## Install

1. Put the `wow-menu` folder in `%APPDATA%\com.edgestation.dashboard\widgets\`.
2. In it, open `helper` and run `Install.cmd` once. Windows may ask to confirm, as the file comes from the web.
3. Add **WoW Menus** to a page. The default grid is 8 x 2 cells: 2 x 2 or less shows the menus, 4 x 2 adds YouTube.

## The helper

Widgets cannot press keys, so `Install.cmd` builds a small program from `helper/WowMenuKeys.cs`, on your PC, with the compiler of Windows. The widget starts it when needed.

- One tap presses one key once, only while a WoW window is in front.
- Only letters, F1 to F12 and Esc, with Shift, Ctrl or Alt. Never the numbers of the action bar.
- It never reads or changes the game. Only this PC can reach it, not web pages.
- With the chat box open, a tap types its letter there, as the keyboard would.
- `Remove.cmd` takes it away.

Blizzard publishes no clear rule about on-screen buttons like these. Players commonly cite "one key press, one action", which this follows, but that is not an approval.

## Keys

Each menu has its key in the widget's settings, such as `B`, `F5` or `Shift+M`. Empty hides the button.

## Icons

The buttons show `icons/<menu>.png` when it exists (`bags.png`, `map.png`, `game.png`, the ids of `menus.js`), else a plain line icon. Replace a picture to change it. The WoW pictures are Blizzard's, so Git ignores that folder.
