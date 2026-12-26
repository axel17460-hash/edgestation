<!--
	Keeps EdgeStation up to date. The Edge page looks for a newer release when it opens, and every 15
	minutes after that. It installs the release at once when the app just opened, else when nobody
	uses the PC. Until then a small button offers it. If the user turned this off, or if the release
	did not install the first time, it asks first.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import Download from '@lucide/svelte/icons/download';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { createAppUpdate, openChangelog } from '#lib/state/app-update.svelte.ts';
	import { installUpdates, settingsReady, updateTried } from '#lib/state/settings.svelte.ts';
	import { onceIdle } from '#lib/tauri/idle.ts';
	import { settingsStore } from '#lib/tauri/store.ts';
	import { overlay } from '#lib/widgets/webview/motion.ts';
	import EdgeDialog from './EdgeDialog.svelte';

	interface Props {
		/** True while another app is full screen. `undefined` until the host tells. */
		fullscreen: boolean | undefined;
	}
	let { fullscreen }: Props = $props();

	/** Large buttons, for a finger on the Edge. */
	const BUTTON = 'h-14 rounded-2xl px-6 text-xl';
	const CHECK_MS = 15 * 60_000;
	const IDLE_MS = 3 * 60_000;

	const offer = createAppUpdate();
	/** The release that the user put off with Later. */
	let later = $state<string>();
	let installing = $state(false);
	/** True until the first check is done, so a release found at launch installs at once. */
	let opening = $state(true);

	const alone = $derived(
		installUpdates.current && !!offer.update && offer.update.version !== updateTried.current
	);

	// Debug builds skip the check, so `tauri dev` does not offer to install a release over the
	// installed app.
	$effect(() => {
		if (import.meta.env.DEV) return;
		const look = async () => {
			if (installing || offer.busy) return;
			await settingsReady;
			await offer.check();
		};
		// Not tracked, or each check would start the next one.
		void untrack(look).then(() => {
			// Later releases wait until nobody uses the PC.
			if (!alone) opening = false;
		});
		const timer = setInterval(look, CHECK_MS);
		return () => clearInterval(timer);
	});

	$effect(() => {
		if (!alone || installing || fullscreen !== false) {
			if (fullscreen) opening = false;
			return;
		}
		if (opening) untrack(() => void install());
		else return onceIdle(IDLE_MS, () => void install());
	});

	async function install() {
		if (!offer.update || installing) return;
		installing = true;
		opening = false;
		// Saved before the installer closes the app. If the old version comes back, it asks.
		updateTried.current = offer.update.version;
		await settingsStore.save().catch(console.error);
		if (await offer.install()) offer.dismiss();
		installing = false;
	}

	function postpone() {
		later = offer.update?.version;
		offer.dismiss();
	}
</script>

{#if offer.update && (alone || (installing && installUpdates.current))}
	<!-- Web views draw above the page, so they leave a hole for the button (see `overlay`). -->
	<div {@attach overlay} class="fixed top-0 left-0 z-40 rounded-br-2xl bg-background">
		<Button
			class="h-14 rounded-none rounded-br-2xl px-6 text-xl"
			disabled={installing}
			onclick={install}
		>
			<Download class="size-6" />{installing ? offer.installLabel : 'Update now'}
		</Button>
	</div>
{:else if offer.update && offer.update.version !== later}
	{@const update = offer.update}
	<!-- Web views draw above the page, so they leave a hole for the backdrop (see `overlay`). It
	     covers the whole Edge, so no widget takes a touch untill the user answers. -->
	<EdgeDialog
		backdropClass="fixed z-50 items-center"
		attach={overlay}
		role="alertdialog"
		aria-labelledby="update-title"
		aria-describedby="update-text"
		class="flex w-[min(40rem,100%)] flex-col gap-6 p-8"
	>
		<div class="grid gap-2">
			<h2 id="update-title" class="text-3xl font-semibold">Update available</h2>
			<p id="update-text" class="text-xl text-muted-foreground">
				EdgeStation {update.version} is ready to download. You have {update.currentVersion}.
			</p>
			{#if offer.error}
				<p class="text-xl text-destructive">{offer.error}</p>
			{/if}
		</div>
		<div class="flex justify-end gap-3">
			<Button variant="link" class="{BUTTON} mr-auto px-0" onclick={openChangelog}>
				<ExternalLink class="size-6" />What's new
			</Button>
			<Button variant="outline" class={BUTTON} disabled={offer.busy} onclick={postpone}>
				Later
			</Button>
			<Button class={BUTTON} disabled={offer.busy} onclick={install}>
				{offer.installLabel}
			</Button>
		</div>
	</EdgeDialog>
{/if}
