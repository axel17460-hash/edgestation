import { settingsReady } from '#lib/state/settings.svelte.ts';
import { upgradeData } from '#lib/state/upgrade-data.ts';

export async function load() {
	await settingsReady;
	await upgradeData().catch(console.error);
}
