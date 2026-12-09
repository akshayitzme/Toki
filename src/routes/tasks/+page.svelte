<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import TaskCard from '#lib/components/TaskCard.svelte';
	import {
		completeTask,
		createTask,
		listActiveTasks,
		softDeleteTask,
		updateTaskNotes,
		type Task,
		type TaskType
	} from '#lib/db';
	import { formatDuration } from '#lib/format';
	import { parseQuickCapture } from '#lib/parse-quick-capture';
	import { showUndo } from '#lib/stores/undo.svelte';

	const DURATION_PILLS = [
		{ id: '15m', label: '15m', ms: 15 * 60 * 1000 },
		{ id: '30m', label: '30m', ms: 30 * 60 * 1000 },
		{ id: '1h', label: '1h', ms: 60 * 60 * 1000 },
		{ id: '2h', label: '2h', ms: 2 * 60 * 60 * 1000 },
		{ id: '3h', label: '3h', ms: 3 * 60 * 60 * 1000 }
	] as const;

	type DurationId = (typeof DURATION_PILLS)[number]['id'] | 'custom';

	let tasks = $state<Task[]>([]);
	let quick = $state('');
	let type = $state<TaskType>('once');
	let durationId = $state<DurationId>('2h');
	let customHours = $state('1');
	let customMinutes = $state('0');
	let deadline = $state('');
	let completingId = $state<number | null>(null);
	let error = $state('');
	/** When true, pill changes come from the user — don't overwrite from parse. */
	let durationTouched = $state(false);

	const parsed = $derived(parseQuickCapture(quick));
	const understoodName = $derived(parsed?.name ?? (quick.trim() || null));
	const understoodTime = $derived(
		parsed && quick.trim() ? formatDuration(parsed.totalRequiredMs) : null
	);

	const selectedMs = $derived.by(() => {
		if (durationId === 'custom') {
			const h = Number(customHours) || 0;
			const m = Number(customMinutes) || 0;
			return (h * 60 + m) * 60 * 1000;
		}
		return DURATION_PILLS.find((p) => p.id === durationId)?.ms ?? 0;
	});

	$effect(() => {
		if (durationTouched || !parsed || !quick.trim()) return;
		const match = DURATION_PILLS.find((p) => p.ms === parsed.totalRequiredMs);
		if (match) {
			durationId = match.id;
		} else {
			durationId = 'custom';
			const totalMin = Math.round(parsed.totalRequiredMs / 60000);
			customHours = String(Math.floor(totalMin / 60));
			customMinutes = String(totalMin % 60);
		}
	});

	async function refresh() {
		tasks = await listActiveTasks();
	}

	onMount(() => {
		void refresh();
	});

	function selectDuration(id: DurationId) {
		durationTouched = true;
		durationId = id;
	}

	async function onCreate(e: Event) {
		e.preventDefault();
		error = '';

		const name = understoodName?.trim() || '';
		const totalRequiredMs = selectedMs;
		if (!name || totalRequiredMs <= 0) {
			error = 'Name and a positive duration are required.';
			return;
		}

		await createTask({
			name,
			type,
			totalRequiredMs,
			deadline: deadline || null
		});

		quick = '';
		deadline = '';
		type = 'once';
		durationId = '2h';
		customHours = '1';
		customMinutes = '0';
		durationTouched = false;
		await refresh();
	}

	async function onNotesChange(task: Task, next: string) {
		await updateTaskNotes(task.id!, next);
		const idx = tasks.findIndex((t) => t.id === task.id);
		if (idx >= 0) {
			tasks[idx] = { ...tasks[idx]!, notes: next.trimEnd() };
		}
	}

	async function onComplete(task: Task) {
		completingId = task.id!;
		await new Promise((r) => setTimeout(r, 420));
		await completeTask(task.id!);
		completingId = null;
		await refresh();
	}

	async function onDelete(task: Task) {
		await softDeleteTask(task.id!);
		showUndo(`Deleted “${task.name}”`, task.id!);
		await refresh();
	}
</script>

<section class="tasks-page">
	<header class="hero">
		<h1 class="page-title">Tasks</h1>
		<p class="page-sub">Capture lightly. Commit calmly.</p>
	</header>

	<form class="composer" aria-label="New task" onsubmit={onCreate}>
		<label class="lbl" for="cap">New task</label>
		<div class="cap">
			<input
				id="cap"
				type="text"
				bind:value={quick}
				placeholder="Design 2h"
				aria-label="New task"
				autocomplete="off"
			/>
		</div>

		{#if understoodName}
			<div class="understood">
				<span class="understood-label">Understood as</span>
				<span class="chip">
					<small>Name</small>
					{understoodName}
				</span>
				{#if understoodTime}
					<span class="chip" style="animation-delay: 0.12s">
						<small>Time</small>
						{understoodTime}
					</span>
				{/if}
			</div>
		{/if}

		<div class="controls">
			<div>
				<div class="lbl control-lbl">Type</div>
				<div class="seg" role="radiogroup" aria-label="Type">
					<span class="thumb" class:daily={type === 'daily'}></span>
					<label class:on={type === 'once'}>
						<input type="radio" name="type" value="once" bind:group={type} />
						One-time
					</label>
					<label class:on={type === 'daily'}>
						<input type="radio" name="type" value="daily" bind:group={type} />
						Daily
					</label>
				</div>
			</div>

			<div>
				<div class="lbl control-lbl">Time needed</div>
				<div class="pills" role="radiogroup" aria-label="Time needed">
					{#each DURATION_PILLS as pill}
						<label class="pill">
							<input
								type="radio"
								name="dur"
								checked={durationId === pill.id}
								onchange={() => selectDuration(pill.id)}
							/>
							<span>{pill.label}</span>
						</label>
					{/each}
					<label class="pill">
						<input
							type="radio"
							name="dur"
							checked={durationId === 'custom'}
							onchange={() => selectDuration('custom')}
						/>
						<span>Custom</span>
					</label>
				</div>
				{#if durationId === 'custom'}
					<div class="custom-row">
						<label class="field tight">
							Hours
							<input type="number" min="0" max="24" bind:value={customHours} />
						</label>
						<label class="field tight">
							Minutes
							<input type="number" min="0" max="59" step="5" bind:value={customMinutes} />
						</label>
					</div>
				{/if}
			</div>

			<div>
				<label class="lbl control-lbl" for="dl">Deadline</label>
				<input id="dl" class="date" type="date" bind:value={deadline} />
			</div>
		</div>

		<div class="footer">
			<p class="hint">Notes can be added after, on the task.</p>
			<button type="submit" class="go">
				Add task
				<svg
					width="18"
					height="18"
					viewBox="0 0 18 18"
					fill="none"
					stroke="currentColor"
					stroke-width="1.6"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<path d="M3 9h12M10.5 4.5L15 9l-4.5 4.5" />
				</svg>
			</button>
		</div>
	</form>

	{#if error}
		<p class="error">{error}</p>
	{/if}

	<div class="list-head">
		<div class="lbl">Your tasks</div>
		<div class="count">
			{#if tasks.length === 0}
				Nothing yet
			{:else if tasks.length === 1}
				1 in progress
			{:else}
				{tasks.length} in progress
			{/if}
		</div>
	</div>

	<div class="list">
		{#each tasks as task, i (task.id)}
			<TaskCard
				{task}
				index={i}
				completing={completingId === task.id}
				onFocus={() => goto(`/?task=${task.id}`)}
				onSchedule={() => goto(`/schedule?task=${task.id}`)}
				onComplete={() => onComplete(task)}
				onDelete={() => onDelete(task)}
				onNotesChange={(next) => onNotesChange(task, next)}
			/>
		{:else}
			<p class="empty">No active tasks yet.</p>
		{/each}
	</div>
</section>

<style>
	.tasks-page {
		padding-bottom: 2rem;
	}

	.hero {
		margin: 0.25rem 0 1.75rem;
	}

	.hero .page-title {
		font-size: clamp(2rem, 4vw, 2.75rem);
		font-weight: 400;
		margin-bottom: 0.35rem;
	}

	.hero .page-sub {
		margin-bottom: 0;
	}

	.lbl {
		font-size: 0.75rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: var(--text-muted);
	}

	.composer {
		background: var(--surface);
		border-radius: 2rem;
		padding: 2rem 2.25rem 1.85rem;
		box-shadow: var(--shadow-paper);
		display: flex;
		flex-direction: column;
		gap: 0;
	}

	.cap {
		position: relative;
		margin-top: 0.85rem;
	}

	.cap input {
		width: 100%;
		box-sizing: border-box;
		border: 0;
		background: transparent;
		font-family: var(--font-display);
		font-size: clamp(1.45rem, 3vw, 2rem);
		font-weight: 400;
		color: var(--text);
		padding: 0.55rem 0 0.95rem;
		outline: none;
	}

	.cap input::placeholder {
		color: color-mix(in srgb, var(--text-muted) 85%, transparent);
	}

	.cap::before {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		height: 1px;
		background: color-mix(in srgb, var(--clay) 18%, transparent);
	}

	.cap::after {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		height: 2px;
		border-radius: 2px;
		background: linear-gradient(90deg, var(--matcha), var(--sakura));
		transform: scaleX(0.12);
		transform-origin: left;
		opacity: 0.5;
		transition:
			transform 0.9s var(--ease-water),
			opacity 0.6s ease;
	}

	.cap:focus-within::after {
		transform: scaleX(1);
		opacity: 1;
	}

	.understood {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.6rem;
		margin-top: 1.1rem;
	}

	.understood-label {
		font-size: 0.82rem;
		color: var(--text-muted);
		margin-right: 0.15rem;
	}

	.chip {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.45rem 0.85rem;
		border-radius: 999px;
		font-size: 0.82rem;
		background: color-mix(in srgb, var(--matcha) 14%, transparent);
		animation: chip-pop 0.9s var(--ease-water) both;
	}

	.chip small {
		color: var(--text-muted);
		font-size: 0.72rem;
	}

	@keyframes chip-pop {
		from {
			opacity: 0;
			transform: translateY(6px) scale(0.96);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	.controls {
		display: flex;
		flex-wrap: wrap;
		gap: 1.75rem 2.25rem;
		margin-top: 2rem;
		align-items: flex-end;
	}

	.control-lbl {
		display: block;
		margin-bottom: 0.6rem;
	}

	.seg {
		position: relative;
		display: inline-flex;
		background: color-mix(in srgb, var(--clay) 8%, transparent);
		border-radius: 999px;
		padding: 4px;
	}

	.seg .thumb {
		position: absolute;
		top: 4px;
		bottom: 4px;
		left: 4px;
		width: calc(50% - 4px);
		border-radius: 999px;
		background: var(--surface);
		box-shadow: var(--shadow-soft);
		transition: transform 0.7s var(--ease-water);
	}

	.seg .thumb.daily {
		transform: translateX(100%);
	}

	.seg label {
		position: relative;
		z-index: 1;
		min-width: 5.75rem;
		min-height: 2.5rem;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 0.88rem;
		color: var(--text-muted);
		cursor: pointer;
		transition: color 0.5s ease;
	}

	.seg label.on {
		color: var(--text);
	}

	.seg input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}

	.pills {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.pill {
		cursor: pointer;
	}

	.pill input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}

	.pill span {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 3.5rem;
		min-height: 2.75rem;
		box-sizing: border-box;
		border-radius: 999px;
		padding: 0 0.85rem;
		background: color-mix(in srgb, var(--clay) 8%, transparent);
		font-size: 0.88rem;
		color: var(--text-muted);
		transition:
			background 0.6s ease,
			color 0.6s ease,
			transform 0.5s var(--ease-water);
	}

	.pill:hover span {
		background: color-mix(in srgb, var(--clay) 14%, transparent);
	}

	.pill:active span {
		transform: scale(0.94);
	}

	.pill input:checked + span {
		background: color-mix(in srgb, var(--matcha) 32%, transparent);
		color: var(--text);
	}

	.pill input:focus-visible + span {
		outline: 2px solid var(--indigo);
		outline-offset: 2px;
	}

	.custom-row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
		margin-top: 0.75rem;
	}

	.field.tight {
		min-width: 5.5rem;
	}

	.field.tight input {
		min-height: 2.5rem;
		border-radius: 999px;
		padding: 0.45rem 0.85rem;
	}

	.date {
		min-height: 2.75rem;
		box-sizing: border-box;
		border: 0;
		border-radius: 999px;
		background: color-mix(in srgb, var(--clay) 8%, transparent);
		padding: 0 1.1rem;
		font-family: var(--font-ui);
		font-size: 0.88rem;
		color: var(--text);
		transition:
			background 0.6s ease,
			box-shadow 0.6s ease;
	}

	.date:hover {
		background: color-mix(in srgb, var(--clay) 14%, transparent);
	}

	.date:focus {
		outline: none;
		box-shadow: 0 0 0 2px color-mix(in srgb, var(--matcha) 55%, transparent);
	}

	.footer {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 1.15rem;
		margin-top: 2rem;
		padding-top: 1.6rem;
		border-top: 1px solid color-mix(in srgb, var(--clay) 10%, transparent);
	}

	.hint {
		margin: 0;
		font-size: 0.88rem;
		color: var(--text-muted);
	}

	.go {
		display: inline-flex;
		align-items: center;
		gap: 0.6rem;
		min-height: 3.15rem;
		padding: 0 1.6rem;
		border: 0;
		border-radius: 999px;
		background: color-mix(in srgb, var(--matcha) 36%, transparent);
		color: var(--text);
		font-family: var(--font-ui);
		font-size: 0.95rem;
		font-weight: 500;
		cursor: pointer;
		transition:
			background 0.6s ease,
			box-shadow 0.6s ease,
			transform 0.5s var(--ease-water);
	}

	.go :global(svg) {
		transition: transform 0.6s var(--ease-water);
	}

	.go:hover {
		background: color-mix(in srgb, var(--matcha) 48%, transparent);
		box-shadow: 0 8px 24px color-mix(in srgb, var(--matcha) 28%, transparent);
	}

	.go:hover :global(svg) {
		transform: translateX(5px);
	}

	.go:active {
		transform: scale(0.97);
	}

	.error {
		margin: 1rem 0 0;
		color: #a14d4d;
		font-size: 0.9rem;
	}

	.list-head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		margin: 2.5rem 0.35rem 0.5rem;
	}

	.count {
		font-size: 0.82rem;
		color: var(--text-muted);
	}

	.list {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.empty {
		margin: 1rem 0.35rem;
		color: var(--text-muted);
		font-size: 0.95rem;
	}

	@media (max-width: 860px) {
		.composer {
			padding: 1.5rem 1.35rem 1.4rem;
			border-radius: 1.6rem;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.chip,
		.cap::after,
		.go,
		.go :global(svg),
		.pill span,
		.seg .thumb {
			animation: none !important;
			transition: none !important;
		}
	}
</style>
