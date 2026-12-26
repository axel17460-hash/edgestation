// One sign for each kind of goal. Quests keep the "!" and "?" of the game.
const svg = (d) =>
	`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

export const ICON = {
	left: svg('<path d="M15 5l-7 7 7 7"/>'),
	right: svg('<path d="M9 5l7 7-7 7"/>'),
	check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
	sync: svg('<path d="M20 11a8 8 0 0 0-14.5-4L3 9.5M3 4v5.5h5.5M4 13a8 8 0 0 0 14.5 4l2.5-2.5M21 20v-5.5h-5.5"/>'),
	window: svg('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.75"/>')
};

const KILL = svg('<path d="M5 4l11 11M19 4L8 15M4 14l6 6M20 14l-6 6M6 18l-2.5 2.5M18 18l2.5 2.5"/>');
const BAG = svg('<path d="M5 9h14l1 11H4zM8.5 9V7a3.5 3.5 0 0 1 7 0v2"/>');
const FLAG = svg('<path d="M6 21V4M6 5h11l-2.5 4L17 13H6"/>');
const FLY = svg('<path d="M3 13l18-9-6 17-3.5-7z"/>');
const HOME = svg('<path d="M4 11l8-7 8 7M6 10v10h12V10"/>');
const HAND = svg('<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>');
const TALK = svg('<path d="M4 5h16v11H11l-5 4v-4H4z"/>');
const BOOK = svg('<path d="M12 7c-2-2-5-2-8-2v13c3 0 6 0 8 2 2-2 5-2 8-2V5c-3 0-6 0-8 2zM12 7v13"/>');
const DOT = svg('<circle cx="12" cy="12" r="4"/>');

const GOALS = {
	accept: '!',
	turnin: '?',
	complete: FLAG,
	kill: KILL,
	collect: BAG,
	buy: BAG,
	goto: FLAG,
	enter: FLAG,
	fly: FLY,
	getfp: FLY,
	hearth: HOME,
	sethome: HOME,
	use: HAND,
	interact: HAND,
	talk: TALK,
	train: BOOK,
	learn: BOOK,
	skill: BOOK
};

export function glyph(type) {
	const box = document.createElement('span');
	const sign = GOALS[type] ?? DOT;
	const quest = sign.length === 1;
	box.className = quest ? 'glyph quest' : 'glyph';
	if (quest) box.textContent = sign;
	else box.innerHTML = sign;
	return box;
}
