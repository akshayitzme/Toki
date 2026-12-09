<script lang="ts">
	import { page } from '$app/state';
	import ScheduleGrid, { type SlotView } from '#lib/components/ScheduleGrid.svelte';
	import {
		createSlot,
		deleteSlot,
		getActiveTimer,
		getTask,
		listActiveTasks,
		listSlotsForDate,
		updateSlot,
		updateTaskNotes,
		type Task
	} from '#lib/db';
	import { addDays, formatDuration, formatMinOfDay, toDateKey } from '#lib/format';
	import { prefs } from '#lib/stores/preferences.svelte';
	import { startTimer } from '#lib/timer';
	import { goto } from '$app/navigation';

	let date = $state(toDateKey());
	let slots = $state<SlotView[]>([]);
	let tasks = $state<Task[]>([]);
	let activeTaskId = $state<number | null>(null);
	const preferredTaskId = $derived(Number(page.url.searchParams.get('task') || '') || null);
	const hour12 = $derived(prefs.hourFormat === '12');

	const week = $derived(
		Array.from({ length: 7 }, (_, i) => {
			const start = new Date(date + 'T12:00:00');
			const day = start.getDay();
			const mondayOffset = day === 0 ? -6 : 1 - day;
			const d = new Date(start);
			d.setDate(start.getDate() + mondayOffset + i);
			return toDateKey(d);
		})
	);

	const dateHeading = $derived(
		new Date(date + 'T12:00:00').toLocaleDateString(undefined, {
			weekday: 'long',
			day: 'numeric',
			month: 'long',
			year: 'numeric'
		})
	);

	const dayStats = $derived.by(() => {
		if (!slots.length) {
			return { plannedMs: 0, range: 'Nothing planned yet.', openNote: 'The day is open.' };
		}
		const sorted = [...slots].sort((a, b) => a.startMin - b.startMin);
		const plannedMin = sorted.reduce((sum, s) => sum + (s.endMin - s.startMin), 0);
		const first = sorted[0]!;
		const last = sorted[sorted.length - 1]!;
		const range = `${formatMinOfDay(first.startMin, hour12)} to ${formatMinOfDay(last.endMin, hour12)}`;

		let largestGap = 0;
		let gapAt = 0;
		for (let i = 0; i < sorted.length - 1; i++) {
			const gap = sorted[i + 1]!.startMin - sorted[i]!.endMin;
			if (gap > largestGap) {
				largestGap = gap;
				gapAt = sorted[i]!.endMin;
			}
		}

		let openNote = 'No open hour between blocks.';
		if (largestGap >= 30) {
			openNote = `One open ${formatDuration(largestGap * 60000)} at ${formatMinOfDay(gapAt, hour12)}.`;
		}

		return {
			plannedMs: plannedMin * 60000,
			range: `planned, ${range}`,
			openNote
		};
	});

	async function refresh() {
		tasks = await listActiveTasks();
		const raw = await listSlotsForDate(date);
		const views: SlotView[] = [];
		for (const slot of raw) {
			const task = await getTask(slot.taskId);
			if (!task || task.deletedAt) continue;
			views.push({
				...slot,
				name: task.name,
				deadline: task.deadline,
				notes: task.notes ?? ''
			});
		}
		slots = views;
		const timer = await getActiveTimer();
		activeTaskId = timer && timer.mode !== 'break' ? timer.taskId : null;
	}

	$effect(() => {
		date;
		void refresh();
	});

	async function onMove(id: number, startMin: number, endMin: number) {
		await updateSlot(id, { startMin, endMin });
		await refresh();
	}

	async function onCreate(taskId: number, startMin: number, endMin: number) {
		await createSlot({ taskId, date, startMin, endMin });
		await refresh();
	}

	async function onRemove(id: number) {
		await deleteSlot(id);
		await refresh();
	}

	/**
	 * Split at breakAtMin: first segment ends there (task time cut to that point).
	 * After a 15m break, the original remaining work duration continues on the same task
	 * (schedule extends by the break — work time is not shortened).
	 */
	async function onSplitBreak(id: number, breakAtMin: number) {
		const slot = slots.find((s) => s.id === id);
		if (!slot) return;
		const BREAK = 15;
		const remainingWork = slot.endMin - breakAtMin;
		if (breakAtMin < slot.startMin + 15 || remainingWork < 15) return;

		const firstEnd = breakAtMin;
		const secondStart = firstEnd + BREAK;
		const secondEnd = secondStart + remainingWork;

		await updateSlot(id, { endMin: firstEnd });
		await createSlot({
			taskId: slot.taskId,
			date,
			startMin: secondStart,
			endMin: secondEnd
		});
		await refresh();
	}

	async function onStart(taskId: number) {
		await startTimer(taskId);
		await goto(`/?task=${taskId}`);
	}

	async function onNotesChange(taskId: number, notes: string) {
		await updateTaskNotes(taskId, notes);
		const trimmed = notes.trimEnd();
		const slotIdx = slots.findIndex((s) => s.taskId === taskId);
		if (slotIdx >= 0) slots[slotIdx] = { ...slots[slotIdx]!, notes: trimmed };
		const taskIdx = tasks.findIndex((t) => t.id === taskId);
		if (taskIdx >= 0) tasks[taskIdx] = { ...tasks[taskIdx]!, notes: trimmed };
	}

	function dayLabel(d: string) {
		const dt = new Date(d + 'T12:00:00');
		return {
			wd: dt.toLocaleDateString(undefined, { weekday: 'short' }),
			num: String(dt.getDate())
		};
	}
</script>

<section class="sched-page">
	<header class="intro">
		<p class="lbl">{dateHeading}</p>
		<h1 class="title">Schedule</h1>
		<p class="sub">Align blocks to the day. Fifteen-minute calm.</p>
	</header>

	<div class="week-strip">
		<button type="button" class="arrow" onclick={() => (date = addDays(date, -7))}>← Week</button>
		{#each week as d}
			{@const label = dayLabel(d)}
			<button
				type="button"
				class="day-chip"
				class:active={d === date}
				class:today={d === toDateKey()}
				aria-current={d === date ? 'date' : undefined}
				onclick={() => (date = d)}
			>
				<span class="wd">{label.wd}</span>
				<span class="num">{label.num}</span>
			</button>
		{/each}
		<button type="button" class="arrow" onclick={() => (date = addDays(date, 7))}>Week →</button>
	</div>

	<ScheduleGrid
		{date}
		{slots}
		{tasks}
		{preferredTaskId}
		{activeTaskId}
		daySummary={{
			plannedLabel: formatDuration(dayStats.plannedMs),
			rangeLabel: dayStats.range,
			openNote: dayStats.openNote,
			empty: slots.length === 0
		}}
		{onMove}
		{onCreate}
		{onRemove}
		{onSplitBreak}
		{onStart}
		{onNotesChange}
	/>
</section>

<style>
	.sched-page {
		padding-bottom: 1rem;
	}

	.lbl {
		margin: 0;
		font-size: 0.75rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: var(--text-muted);
	}

	.intro {
		margin: 0.15rem 0 1.5rem;
	}

	.title {
		margin: 0.55rem 0 0.4rem;
		font-family: var(--font-display);
		font-weight: 400;
		font-size: clamp(2rem, 5vw, 2.75rem);
		line-height: 1.15;
	}

	.sub {
		margin: 0;
		color: var(--text-muted);
		font-size: 0.95rem;
		line-height: 1.45;
	}

	.week-strip {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.45rem;
		margin-bottom: 1.5rem;
	}

	.arrow {
		border: 0;
		background: none;
		color: var(--text-muted);
		font: 500 0.9rem var(--font-ui);
		cursor: pointer;
		padding: 0.65rem 0.7rem;
		min-height: 2.75rem;
		border-radius: 999px;
		transition:
			color 0.35s var(--ease-water),
			background 0.35s var(--ease-water),
			transform 0.35s var(--ease-water);
	}

	.arrow:hover {
		color: var(--text);
		background: color-mix(in srgb, var(--indigo) 10%, transparent);
		transform: translateX(0);
	}

	.arrow:active {
		transform: scale(0.96);
	}

	.day-chip {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		min-width: 3.5rem;
		min-height: 4rem;
		padding: 0.45rem 0.55rem;
		border: 0;
		border-radius: 1.15rem;
		background: var(--surface);
		color: var(--text-muted);
		box-shadow: var(--shadow-soft);
		cursor: pointer;
		font: 400 0.72rem var(--font-ui);
		transition:
			background 0.4s var(--ease-water),
			color 0.4s var(--ease-water),
			transform 0.35s var(--ease-water),
			box-shadow 0.4s var(--ease-water);
	}

	.day-chip .num {
		font-family: var(--font-display);
		font-size: 1.25rem;
		color: var(--text);
		margin-top: 0.1rem;
		line-height: 1;
	}

	.day-chip:hover {
		transform: translateY(-2px);
		box-shadow:
			var(--shadow-soft),
			0 8px 18px color-mix(in srgb, var(--clay) 10%, transparent);
	}

	.day-chip:active {
		transform: translateY(0) scale(0.96);
	}

	.day-chip.active {
		background: #d3dcc8;
		color: var(--text);
		box-shadow:
			0 1px 2px color-mix(in srgb, var(--clay) 8%, transparent),
			0 0 0 2px color-mix(in srgb, var(--matcha) 28%, transparent);
	}

	.day-chip.today:not(.active) .num {
		color: color-mix(in srgb, var(--sakura) 70%, #8a4545);
	}

	@media (max-width: 640px) {
		.day-chip {
			min-width: 2.85rem;
			min-height: 3.5rem;
		}

		.day-chip .num {
			font-size: 1.1rem;
		}

		.arrow {
			width: 100%;
			text-align: center;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.day-chip,
		.arrow {
			transition: none;
		}

		.day-chip:hover,
		.day-chip:active,
		.arrow:active {
			transform: none;
		}
	}
</style>
