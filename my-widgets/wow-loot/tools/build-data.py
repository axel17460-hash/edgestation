"""Turns the loot tables of two installed WoW addons into data/loot.json, for the widget.

    pip install lupa pillow
    python tools/build-data.py "<World of Warcraft>/_forever_/Interface/AddOns"

- ForeverDungeonJournal (by Exehn): the dungeons, their bosses and drops, and pictures of some.
- ForeverLevelingBiS (by Thunder): the drops of the raids, item levels and stats.

The result is other people's work, for your own use: data/ is not in Git.
"""
import json
import re
import sys
from pathlib import Path

import lupa.lua51 as lupa
from PIL import Image

ADDONS = Path(sys.argv[1])
JOURNAL = ADDONS / "ForeverDungeonJournal"
BIS = ADDONS / "ForeverLevelingBiS"
OUT = Path(__file__).resolve().parent.parent / "data"

# The bosses in the order of the raid. Others come after them.
RAIDS = {
    "The Barrow Deeps": ("Barrow Deeps", "BarrowDeepsHome", [
        "Chillhowl", "Khalith", "Amethrax", "Darlissa", "Elder Tangleclaw", "Well of Sorrow", "Del'lynar",
        "Sonya Darkhallow", "Umbrinoth"]),
    "Hyjal Summit": ("Hyjal Summit", "HyjalSummitHome", [
        "Bandalar", "Time-Lost", "Old Gloomlurker", "Kathris", "Elder Minderel", "Elder Sendariel", "Lady Starsong",
        "Mave Whisperwind", "Vaelorian", "The Wild King", "Ancient of Decay", "Sylvestris", "Gharalis", "Anara",
        "Tracker Stillwind", "Nythus"]),
    "Onyxia's Lair": ("Onyxia's Lair", "OnyxiasLairHome", ["Onyxia"]),
}
ART = {
    "Alcaz Prison": "AlcazPrisonHome", "Blackmaw Hold": "BlackmawHoldHome", "Blackrock Depths": "BlackrockDepthsHome",
    "Lower Blackrock Spire": "BlackrockSpireHome", "Upper Blackrock Spire": "UpperBlackrockSpireHome",
    "Dire Maul: East": "DireMaulHome", "Dire Maul: North": "DireMaulNorthHome", "Dire Maul: West": "DireMaulWestHome",
    "The Drowned City": "DrownedCityHome", "Krol'dok Stronghold": "KroldokHome", "Maraudon": "MaraudonHome",
    "Razorfen Downs": "RazorfenDownsHome", "Scarlet Monastery: Armory": "ScarletMonasteryArmoryHome",
    "Scarlet Monastery: Cathedral": "ScarletMonasteryCathedralHome",
    "Scarlet Monastery: Graveyard": "ScarletMonasteryGraveyardHome",
    "Scarlet Monastery: Library": "ScarletMonasteryLibraryHome", "Scholomance": "ScholomanceHome",
    "Shaper's Terrace": "ShapersTerraceHome", "Stratholme: Living": "StratholmeHome",
    "Stratholme: Undead": "StratholmeUndeadHome", "Sunken Temple": "SunkenTempleHome", "Uldaman": "UldamanHome",
    "Zul'Farrak": "ZulFarrakHome",
}
STATS = {
    "str": "Str", "agi": "Agi", "sta": "Stam", "int": "Int", "spi": "Spi", "atkpwr": "AP", "rgdatkpwr": "Ranged AP",
    "splpwr": "Spell", "spldmg": "Spell dmg", "splheal": "Heal", "critPct": "% Crit", "physCritPct": "% Crit",
    "spellCritPct": "% Spell crit", "hitPct": "% Hit", "rhitPct": "% Ranged hit", "hastePct": "% Haste",
    "manargn": "Mana/5", "healthrgn": "Health/5", "defrtng": "Def", "dodgePct": "% Dodge", "parryPct": "% Parry",
    "blockPct": "% Block", "firsplpwr": "Fire", "frosplpwr": "Frost", "arcsplpwr": "Arcane", "shasplpwr": "Shadow",
    "natsplpwr": "Nature", "holsplpwr": "Holy", "splpen": "Spell pen",
    "firres": "Fire res", "frores": "Frost res", "natres": "Nature res", "arcres": "Arcane res", "shares": "Shadow res",
}
# The slots of the game (inventory types) and the kinds of gear, for the raids.
SLOT = {
    1: "Head", 2: "Neck", 3: "Shoulder", 5: "Chest", 6: "Waist", 7: "Legs", 8: "Feet", 9: "Wrist", 10: "Hands",
    11: "Finger", 12: "Trinket", 13: "One-Hand", 14: "Off Hand", 15: "Ranged", 16: "Back", 17: "Two-Hand",
    20: "Chest", 21: "Main Hand", 22: "Off Hand", 23: "Held In Off-hand", 25: "Thrown", 26: "Ranged", 28: "Relic",
}
ARMOR = {1: "Cloth", 2: "Leather", 3: "Mail", 4: "Plate", 6: "Shield", 7: "Libram", 8: "Idol", 9: "Totem"}
WEAPON = {
    0: "Axe", 1: "Axe", 2: "Bow", 3: "Gun", 4: "Mace", 5: "Mace", 6: "Polearm", 7: "Sword", 8: "Sword", 10: "Staff",
    13: "Fist Weapon", 15: "Dagger", 16: "", 18: "Crossbow", 19: "Wand",
}


def sandbox():
    """A Lua with nothing but its language: an addon has no business with files."""
    lua = lupa.LuaRuntime(encoding="utf-8", register_eval=False, register_builtins=False)
    lua.execute("os, io, package, require, dofile, loadfile, debug, module = nil")
    load = lua.eval("function(text, name, ...) return assert(loadstring(text, name))(...) end")
    return lua, lambda path, *args: load(path.read_text("utf-8"), path.name, *args)


def values(table):
    return [table[i] for i in range(1, len(table) + 1)] if table else []


def short(item):
    """The stats in a few words: '+5 Spi · +14 Stam'."""
    parts = []
    if item["weapon"]:
        parts.append(f"{item['weapon']['dps']:g} DPS")
    for key, label in STATS.items():
        amount = item["stats"][key] if item["stats"] else None
        if amount:
            parts.append(f"+{amount:g}{label}" if label[0] == "%" else f"+{amount:g} {label}")
    return " · ".join(parts)


def main():
    lua, run = sandbox()
    items_ns = lua.table()
    run(BIS / "Data" / "Items.lua", "ForeverLevelingBiS", items_ns)
    gear = items_ns.Items

    ns = lua.table(Constants=lua.table())
    lua.globals().ForeverDungeonJournal_NS = ns
    for name in ("Dungeons", "SharedLoot"):
        run(JOURNAL / "Data" / f"{name}.lua", "ForeverDungeonJournal", ns)

    def entry(id, name, slot, quality, boss=None, source=None):
        out = {"id": id, "name": name, "slot": slot, "q": quality}
        known = gear[id]
        if known:
            out["ilvl"], out["req"] = known["itemLevel"], known["reqLevel"]
            if text := short(known):
                out["stats"] = text
            for drop in values(known["sources"]):
                if boss and drop["npc"] == boss and drop["pct"]:
                    out["pct"] = drop["pct"]
        if source:
            out["from"] = source
        return out

    places = []
    for name, dungeon in ns.DB.items():
        low, high = map(int, re.findall(r"\d+", dungeon["level"]))
        shared = ns.SHARED_BY_BOSS[name]
        bosses = []
        for boss in values(dungeon["bosses"]):
            loot = values(boss["loot"]) + values(shared[boss["name"]] if shared else None)
            if not loot:
                continue
            one = {"name": boss["name"], "loot": [
                entry(i[1], i[2], i[3], i[4], boss["name"], i[5] if boss["trash"] and i[5] else None) for i in loot]}
            if boss["rare"]:
                one["tag"] = boss["rareLabel"] or "Rare"
            elif boss["optional"]:
                one["tag"] = "Optional"
            bosses.append(one)
        places.append({"name": name, "level": [low, high], "bosses": bosses, "art": ART.get(name)})
    places.sort(key=lambda p: (p["level"], p["name"]))

    drops = {zone: {} for zone in RAIDS}
    for id, item in gear.items():
        for source in values(item["sources"]):
            if source["type"] == "drop" and source["zone"] in RAIDS:
                kind = (ARMOR if item["class"] == 4 else WEAPON if item["class"] == 2 else {}).get(item["subclass"], "")
                slot = SLOT.get(item["slot"], "Item")
                if kind and not (slot == "Back"):
                    slot = f"{slot}, {kind}"
                drops[source["zone"]].setdefault(source["npc"], []).append(
                    entry(id, item["name"], slot, item["quality"], source["npc"]))
    for zone, (name, art, order) in RAIDS.items():
        def rank(boss):
            return next((i for i, start in enumerate(order) if boss.startswith(start)), 98 + (boss == "Trash"))
        bosses = [{"name": "Trash Drops" if boss == "Trash" else boss, "loot": loot}
                  for boss, loot in sorted(drops[zone].items(), key=lambda pair: rank(pair[0]))]
        places.append({"name": name, "level": [60, 60], "raid": True, "bosses": bosses, "art": art})

    (OUT / "art").mkdir(parents=True, exist_ok=True)
    for place in places:
        if not place["art"]:
            del place["art"]
            continue
        picture = Image.open(JOURNAL / "Media" / f"{place['art']}.blp").convert("RGB")
        place["art"] = f"{place['art'].removesuffix('Home').lower()}.jpg"
        picture.save(OUT / "art" / place["art"], quality=88)
    (OUT / "loot.json").write_text(
        json.dumps({"places": places}, ensure_ascii=False, separators=(",", ":")), "utf-8")
    print(len(places), "places,", sum(len(b["loot"]) for p in places for b in p["bosses"]), "drops")


main()
