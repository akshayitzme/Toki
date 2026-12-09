<script lang="ts">
	import { onMount } from 'svelte';
	import DeadlineCalendar from '#lib/components/DeadlineCalendar.svelte';
	import { listTasksWithDeadlines, type Task } from '#lib/db';

	let tasks = $state<Task[]>([]);

	onMount(() => {
		void listTasksWithDeadlines().then((t) => (tasks = t));
	});
</script>

<section>
	<h1 class="page-title">Deadlines</h1>
	<p class="page-sub">What remains, without the noise.</p>

	{#if tasks.length === 0}
		<p class="empty surface-panel">No upcoming deadlines. Enjoy the space.</p>
	{:else}
		<DeadlineCalendar {tasks} />
	{/if}
</section>

<style>
	.empty {
		margin: 0;
		color: var(--text-muted);
		font-size: 0.95rem;
		line-height: 1.5;
	}
</style>
