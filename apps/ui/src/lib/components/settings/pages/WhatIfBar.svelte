<script lang="ts">
	import Plus from '@lucide/svelte/icons/plus';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Select from '#lib/components/ui/select/index.ts';

	export interface Chip {
		key: string;
		label: string;
		on: boolean;
	}

	/** What goes on now, or what the user asks about. A click on a chip asks "what if". */
	let {
		chips,
		trying,
		programs,
		ontoggle,
		onprogram,
		onnothing,
		onback
	}: {
		chips: Chip[];
		/** True while the page shows what the user asks about, and not what is on the Edge. */
		trying: boolean;
		/** The names of the other programs that the user can ask about. */
		programs: string[];
		ontoggle: (key: string) => void;
		onprogram: (name: string) => void;
		onnothing: () => void;
		/** Not set if there is no "now" to go back to. */
		onback?: () => void;
	} = $props();
</script>

<div class="flex flex-wrap items-center gap-2 text-sm">
	<span class={['mr-1', trying ? 'font-semibold' : 'text-muted-foreground']}>
		{trying ? 'What if:' : 'Right now:'}
	</span>
	{#each chips as { key, label, on } (key)}
		<button
			type="button"
			aria-pressed={on}
			class={[
				'inline-flex h-9 max-w-64 items-center gap-2 rounded-full border px-3.5 font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
				on
					? 'border-primary bg-primary/20'
					: 'border-input text-muted-foreground hover:text-foreground'
			]}
			onclick={() => ontoggle(key)}
		>
			<span
				class={['size-2 shrink-0 rounded-full border', on ? 'border-primary bg-primary' : '']}
				class:border-muted-foreground={!on}
				aria-hidden="true"
			></span>
			<span class="truncate">{label}</span>
		</button>
	{/each}
	{#if programs.length}
		<Select.Root type="single" value="" onValueChange={onprogram}>
			<Select.Trigger class="h-9! rounded-full! border-dashed! px-3.5!">
				<Plus />Another program
			</Select.Trigger>
			<Select.Content class="max-h-80">
				{#each programs as name (name)}
					<Select.Item value={name} label={name} />
				{/each}
			</Select.Content>
		</Select.Root>
	{/if}
	{#if chips.some(({ on }) => on)}
		<Button variant="ghost" class="rounded-full" onclick={onnothing}>Nothing going on</Button>
	{/if}
	{#if trying && onback}
		<Button variant="secondary" class="rounded-full" onclick={onback}>Back to now</Button>
	{/if}
</div>
