import { newId } from '#lib/lists.ts';
import { widgetDataStore } from '#lib/tauri/store.ts';
import type { WidgetManifest } from '#lib/widgets/types.ts';
import { widgetSize } from './defaults';
import { clampRect, XENEON_EDGE } from './grid';
import type { Manifests } from './moments';
import { placementsOf } from './pages';
import type { GridSize, Page, Placement } from './types';

/** The sizes in manifests are for a page of 8 × 2 cells. */
const SIZES: GridSize = { cols: 8, rows: 2 };

/** The size that a widget likes on `grid`, in cells. */
export function likes(grid: GridSize, manifest: Partial<WidgetManifest> = {}) {
	const { w, h } = manifest.adapt?.best ?? widgetSize(manifest);
	const rows = Math.max(1, Math.round((h * grid.rows) / SIZES.rows));
	const { ratio } = manifest.adapt ?? {};
	const cols = ratio
		? ((rows / grid.rows) * XENEON_EDGE.height * ratio * grid.cols) / XENEON_EDGE.width
		: (w * grid.cols) / SIZES.cols;
	const { w: width, h: height } = clampRect(grid, {
		...{ x: 0, y: 0 },
		w: Math.max(1, Math.round(cols)),
		h: rows
	});
	return { w: width, h: height };
}

/**
 * A new placement of `widget` for a page with `grid`. It starts with the settings of another
 * placement of the same widget or program, if there is one.
 */
export function newWidget(
	pages: Page[],
	grid: GridSize,
	widget: string,
	manifests: Manifests
): Placement {
	const all = pages.flatMap(placementsOf);
	const manifest = manifests.get(widget);
	const like =
		all.find((item) => item.widget === widget && item.settings) ??
		all.find((item) => manifest?.adapt?.replaces?.includes(item.widget));
	return {
		...{ id: newId(), widget, x: 0, y: 0 },
		...likes(grid, manifest),
		...(like?.settings && { settings: like.settings }),
		...(like?.profile && { profile: like.profile })
	};
}

/** Copies placements for another page. `ids` gets the new id of each old one. */
export function copyPlacements(items: Placement[], ids: Map<string, string>): Placement[] {
	return items.map((item) => {
		const id = newId();
		ids.set(item.id, id);
		return {
			...item,
			id,
			...(item.above && { above: copyPlacements(item.above, ids) }),
			...(item.below && { below: copyPlacements(item.below, ids) })
		};
	});
}

/** Copies what the widgets saved for their placement, such as the keys of a launcher. */
export async function copyData(ids: Map<string, string>) {
	for (const [key, value] of await widgetDataStore.entries()) {
		const [kind, id, ...rest] = key.split('/');
		const copy = kind === 'instance' && ids.get(id);
		if (copy) await widgetDataStore.set([kind, copy, ...rest].join('/'), value);
	}
}
