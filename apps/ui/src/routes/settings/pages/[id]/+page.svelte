<script lang="ts">
	import { page } from '$app/state';
	import EdgePages from '#lib/components/settings/pages/EdgePages.svelte';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
</script>

<!-- `?widget=<placement id>` opens the settings of that widget, for example from the Browser
     profiles page. -->
<EdgePages id={params.id} widget={page.url.searchParams.get('widget') ?? undefined} />
