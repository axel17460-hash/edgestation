import { expect, it } from 'vitest';
import { isQuiet, mayAsk } from './ask';

it('does not ask about parts of Windows, browsers and installers', () => {
	const quiet = ['explorer.exe', 'chrome.exe', 'installer_1.2.exe', 'searchhost.exe'];
	expect(quiet.filter(isQuiet)).toEqual(quiet);
	expect(['wow.exe', 'jptrad.exe', 'discord.exe', 'zenless.exe'].some(isQuiet)).toBe(false);
});
it('stops after two questions without an answer, or after a no', () => {
	expect(mayAsk(undefined)).toBe(true);
	expect(mayAsk({ name: 'WoW', times: 1 })).toBe(true);
	expect(mayAsk({ name: 'WoW', times: 2 })).toBe(false);
	expect(mayAsk({ name: 'WoW', times: 1, never: true })).toBe(false);
});
