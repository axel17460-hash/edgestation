# WoW Loot

What each boss of WoW Forever drops: 35 dungeons and 3 raids, with the pictures and tooltips of the items.

- **Wide**: bosses, their loot and the tooltip side by side. **Medium**: tap an item for its tooltip. **Small**: one boss at a time, with arrows.
- Shows what the class of your last character can use. Tap the class to see everything.
- Dungeons for your level come first.
- Opens on the instance you were in at your last `/reload` or logout. That and your class come from the Edge Menus addon and the helper of the **WoW Menus** widget. Without them, pick a class in the settings.

## The loot tables

`data/` is made from two addons installed on this PC, Dungeon Journal (Exehn) and Leveling BiS (Thunder), and is their work: it is for personal use and not in Git. To make it again after they update:

    pip install lupa pillow
    python tools/build-data.py "C:\Program Files (x86)\World of Warcraft\_forever_\Interface\AddOns"

Pictures and full tooltips load from Wowhead when an item first shows.
