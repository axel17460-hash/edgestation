import type { Asked } from '#lib/state/settings.svelte.ts';

/**
 * Programs that the Edge does not ask about: the parts of Windows, and the browsers, because what
 * goes on there is a page or a video.
 */
const QUIET = new RegExp(
	'^(' +
		[
			'explorer|searchhost|searchapp|startmenuexperiencehost|shellexperiencehost|shellhost',
			'applicationframehost|systemsettings|lockapp|textinputhost|taskmgr|snippingtool|consent',
			'pickerhost|credentialuibroker|rundll32|dllhost|msiexec|setup|install.*|unins.*',
			'chrome|msedge|firefox|opera|brave|vivaldi|arc|zen|librewolf|waterfox|thorium|floorp'
		].join('|') +
		')\\.exe$'
);
export const isQuiet = (file: string) => QUIET.test(file);

/** The Edge stops to ask after the user did not answer this many times. */
export const MAX_ASKS = 2;
export const mayAsk = (asked: Asked | undefined) =>
	!asked || (!asked.never && asked.times < MAX_ASKS);
