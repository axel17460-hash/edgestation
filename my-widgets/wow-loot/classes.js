// What each class of the game can use, as in Classic.
const CLOTH = ['Cloth'];
const RANGED = ['Bow', 'Gun', 'Crossbow', 'Thrown'];
const CASTER = ['Dagger', 'Staff', 'Wand', 'Held In Off-hand'];

// armor: what the class wears, without the lighter kinds it only wears for lack of better.
// one, two: its one-handed and two-handed weapons. other: the rest.
const CLASSES = {
	DRUID: { armor: ['Leather'], one: ['Dagger', 'Mace', 'Fist Weapon'], two: ['Mace', 'Staff'], other: ['Held In Off-hand', 'Idol'] },
	HUNTER: { armor: ['Leather', 'Mail'], one: ['Axe', 'Sword', 'Dagger', 'Fist Weapon'], two: ['Axe', 'Sword', 'Polearm', 'Staff'], other: [...RANGED, 'Quiver', 'Ammo Pouch', 'Arrow', 'Bullet'] },
	MAGE: { armor: CLOTH, one: ['Dagger', 'Sword'], two: ['Staff'], other: CASTER },
	PALADIN: { armor: ['Mail', 'Plate'], one: ['Axe', 'Mace', 'Sword'], two: ['Axe', 'Mace', 'Sword', 'Polearm'], other: ['Shield', 'Held In Off-hand', 'Libram'] },
	PRIEST: { armor: CLOTH, one: ['Dagger', 'Mace'], two: ['Staff'], other: CASTER },
	ROGUE: { armor: ['Leather'], one: ['Dagger', 'Sword', 'Mace', 'Fist Weapon'], two: [], other: RANGED },
	SHAMAN: { armor: ['Leather', 'Mail'], one: ['Axe', 'Mace', 'Dagger', 'Fist Weapon'], two: ['Axe', 'Mace', 'Staff'], other: ['Shield', 'Held In Off-hand', 'Totem'] },
	WARLOCK: { armor: CLOTH, one: ['Dagger', 'Sword'], two: ['Staff'], other: CASTER },
	WARRIOR: { armor: ['Mail', 'Plate'], one: ['Axe', 'Mace', 'Sword', 'Dagger', 'Fist Weapon'], two: ['Axe', 'Mace', 'Sword', 'Polearm', 'Staff'], other: ['Shield', ...RANGED] }
};
const ARMOR = ['Cloth', 'Leather', 'Mail', 'Plate'];
const WEAPON = ['Axe', 'Mace', 'Sword', 'Dagger', 'Fist Weapon', 'Polearm', 'Staff'];
const OTHER = ['Shield', 'Wand', 'Idol', 'Libram', 'Totem', 'Quiver', 'Ammo Pouch', 'Arrow', 'Bullet', ...RANGED];

export const className = (id) => id[0] + id.slice(1).toLowerCase();
export const isClass = (id) => Object.hasOwn(CLASSES, id);
export const isRecipe = ({ slot }) => /recipe|blueprint/i.test(slot);

/** Whether a class would want `item`. Jewelry, cloaks, quest items and the like suit everyone. */
export function suits(id, { slot }) {
	if (!isClass(id)) return true;
	const [place, kind = place] = slot.split(', ');
	const can = CLASSES[id];
	if (place === 'Back') return true;
	if (/^held in off-hand$/i.test(place)) return can.other.includes('Held In Off-hand');
	if (ARMOR.includes(kind)) return can.armor.includes(kind);
	if (WEAPON.includes(kind)) return (place === 'Two-Hand' ? can.two : can.one).includes(kind);
	if (OTHER.includes(kind)) return can.other.includes(kind);
	return true;
}
