<script lang="ts">
	import type { WidgetApi } from '@edgestation/sdk';

	let props: { api: WidgetApi } = $props();
	// `api` does not change.
	// svelte-ignore state_referenced_locally
	const { api } = props;

	let open = $state(false);
	// Until the app tells more, there is no video, so a contextual area gives the place away.
	api.idle(true);

	const hold = (el: HTMLElement) =>
		api.floatingVideo(el, (value) => {
			open = value;
			api.idle(!value);
		});
</script>

<!-- The window of the browser shows over this box. The text shows while there is no video, and the
     icon also while the pages move. -->
<div class="video" {@attach hold}>
	<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
		<path d="M21 9V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v10c0 1.1.9 2 2 2h4" />
		<rect class="small" x="12" y="13" width="10" height="7" rx="2" />
	</svg>
	{#if !open}
		<span class="name">No floating video</span>
		<span class="hint">Open picture-in-picture in your browser, and the video comes here.</span>
	{/if}
</div>

<style>
	.video {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 3cqh;
		height: 100%;
		padding: 0 6cqw;
		box-sizing: border-box;
		color: var(--muted-foreground);
		text-align: center;
	}

	.icon {
		width: min(24cqh, 24cqw);
		fill: none;
		stroke: currentColor;
		stroke-width: 1.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.small {
		fill: currentColor;
	}

	.name {
		font-size: min(8cqh, 6cqw);
		font-weight: 600;
	}

	.hint {
		font-size: min(5cqh, 4cqw);
	}
</style>
