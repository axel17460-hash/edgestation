# WoW Menus

Touch buttons for the menus of World of Warcraft (keys of WoW Forever).

## Install

1. Put the `wow-menu` folder in `%APPDATA%\com.edgestation.dashboard\widgets\`.
2. In it, open `helper` and run `Install.cmd` once. Windows may ask to confirm, as the file comes from the web.
3. Copy `addon/EdgeMenus` to `World of Warcraft/_forever_/Interface/AddOns/`, then restart the game.
4. Add **WoW Menus** to a page. The buttons adapt to any size.

## The addon

- It links each button to its menu through a combination nobody types (Ctrl+Shift+F1 and so on). Your own keys stay as they are.
- It saves your level, XP, gold and a few more facts for the bar under the buttons. The game writes them only when you log out or type `/reload`.
- **Professions** takes two taps: the first shows your own professions, the second opens one in the game. **All** opens the game's profession book. The list is the one of the character you last logged out of, so type `/reload` after you change character or learn a profession.
- `/edge` in the chat tells whether every menu is linked.

## The helper

Widgets cannot press keys, so `Install.cmd` builds a small program from `helper/WowMenuKeys.cs`, on your PC, with the compiler of Windows. The widget starts it when needed.

- One tap presses one key once, only while a WoW window is in front.
- Only letters, F1 to F12 and Esc, with Shift, Ctrl or Alt. Never the numbers of the action bar.
- It never looks into the running game or changes it. It reads one file, the one the addon saves. Only this PC can reach it, not web pages.
- With the chat box open, a tap types its letter there, as the keyboard would.
- `Remove.cmd` takes it away.

Blizzard publishes no clear rule about on-screen buttons like these. Players commonly cite "one key press, one action", which this follows, but that is not an approval.

## Keys without the addon

Set **Keys** to "My own WoW keys" in the widget's settings, then give each menu its key, such as `B`, `F5` or `Shift+M`. Empty hides the button.

## Icons

The buttons show `icons/<menu>.png` when it exists (`bags.png`, `map.png`, `game.png`, the ids of `menus.js` and `professions.js`, and `book.png` for **All**), else a plain line icon. Replace a picture to change it. The WoW pictures are Blizzard's, so Git ignores that folder.
