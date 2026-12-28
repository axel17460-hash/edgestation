import { copyData } from '#lib/layout/new-placement.ts';
import type { Page } from '#lib/layout/types.ts';
import { copiesIn, upgradePages } from '#lib/layout/upgrade.ts';
import { settingsStore } from '#lib/tauri/store.ts';
import { pages } from './settings.svelte';

/**
 * Gives the widgets on pages that the upgrade made what the first ones saved, then saves the pages,
 * so that it happens once. Only the Edge window does it, before its widgets mount.
 */
export async function upgradeData() {
	const saved = await settingsStore.get<Page[]>('pages');
	if (!saved) return;
	const next = upgradePages(saved);
	if (next.length === saved.length) return;
	const copies = copiesIn(next.filter(({ id }) => !saved.some((page) => page.id === id)));
	for (const copy of copies) await copyData(new Map([copy]));
	pages.current = next;
}
