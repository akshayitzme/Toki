<script lang="ts">
	import { daysUntil, formatDeadlineRemaining, formatDuration, toDateKey } from '../format';
	import { colorForTask } from '../task-colors';
	import type { Task } from '../db';

	let {
		tasks = []
	}: {
		tasks?: Task[];
	} = $props();

	const todayKey = toDateKey();

	const now = new Date();
	let cursor = $state({ year: now.getFullYear(), month: now.getMonth() });
	let selectedKey = $state(todayKey);

	type Urgency = 'calm' | 'near' | 'tight' | 'late';

	function urgency(task: Task): Urgency {
		if (!task.deadline) return 'calm';
		const days = daysUntil(task.deadline);
		const neededHours = task.remainingMs / 3_600_000;
		if (days < 0) return 'late';
		if (days <= 1 || neededHours > days * 6) return 'tight';
		if (days <= 3) return 'near';
		return 'calm';
	}

	function dayUrgency(dayTasks: Task[]): Urgency {
		if (dayTasks.some((t) => urgency(t) === 'late')) return 'late';
		if (dayTasks.some((t) => urgency(t) === 'tight')) return 'tight';
		if (dayTasks.some((t) => urgency(t) === 'near')) return 'near';
		return 'calm';
	}

	const byDate = $derived.by(() => {
		const map = new Map<string, Task[]>();
		for (const task of tasks) {
			if (!task.deadline) continue;
			const list = map.get(task.deadline) ?? [];
			list.push(task);
			map.set(task.deadline, list);
		}
		return map;
	});

	const monthLabel = $derived(
		new Date(cursor.year, cursor.month, 1).toLocaleDateString(undefined, {
			month: 'long',
			year: 'numeric'
		})
	);

	const selectedLabel = $derived(
		new Date(selectedKey + 'T12:00:00').toLocaleDateString(undefined, {
			weekday: 'long',
			month: 'long',
			day: 'numeric'
		})
	);

	const selectedTasks = $derived(byDate.get(selectedKey) ?? []);

	const weekdays = $derived(
		Array.from({ length: 7 }, (_, i) => {
			// Monday-first week
			const d = new Date(2024, 0, 1 + i); // Mon Jan 1 2024
			return d.toLocaleDateString(undefined, { weekday: 'short' });
		})
	);

	type CalCell = {
		key: string;
		day: number;
		inMonth: boolean;
		isToday: boolean;
		tasks: Task[];
		urgency: Urgency;
	};

	const cells = $derived.by(() => {
		const first = new Date(cursor.year, cursor.month, 1);
		const startOffset = (first.getDay() + 6) % 7; // Mon=0
		const start = new Date(first);
		start.setDate(1 - startOffset);

		const out: CalCell[] = [];
		for (let i = 0; i < 42; i++) {
			const d = new Date(start);
			d.setDate(start.getDate() + i);
			const key = toDateKey(d);
			const dayTasks = byDate.get(key) ?? [];
			out.push({
				key,
				day: d.getDate(),
				inMonth: d.getMonth() === cursor.month,
				isToday: key === todayKey,
				tasks: dayTasks,
				urgency: dayUrgency(dayTasks)
			});
		}
		return out;
	});

	function shiftMonth(delta: number) {
		const d = new Date(cursor.year, cursor.month + delta, 1);
		cursor = { year: d.getFullYear(), month: d.getMonth() };
	}

	function goToday() {
		const d = new Date();
		cursor = { year: d.getFullYear(), month: d.getMonth() };
		selectedKey = todayKey;
	}

	function selectDay(key: string) {
		selectedKey = key;
		const d = new Date(key + 'T12:00:00');
		if (d.getMonth() !== cursor.month || d.getFullYear() !== cursor.year) {
			cursor = { year: d.getFullYear(), month: d.getMonth() };
		}
	}
</script>

<div class="cal-shell">
	<div class="calendar surface-panel">
		<header class="cal-head">
			<button type="button" class="nav-btn" onclick={() => shiftMonth(-1)} aria-label="Previous month">
				‹
			</button>
			<div class="title-block">
				<h2 class="month-title">{monthLabel}</h2>
				<button type="button" class="today-link" onclick={goToday}>Today</button>
			</div>
			<button type="button" class="nav-btn" onclick={() => shiftMonth(1)} aria-label="Next month">
				›
			</button>
		</header>

		<div class="weekdays" aria-hidden="true">
			{#each weekdays as label}
				<span>{label}</span>
			{/each}
		</div>

		<div class="grid" role="grid" aria-label="Deadline calendar">
			{#each cells as cell (cell.key)}
				<button
					type="button"
					class="day"
					class:out={!cell.inMonth}
					class:today={cell.isToday}
					class:selected={cell.key === selectedKey}
					class:has={cell.tasks.length > 0}
					class:near={cell.urgency === 'near'}
					class:tight={cell.urgency === 'tight' || cell.urgency === 'late'}
					aria-label="{cell.key}{cell.tasks.length
						? `, ${cell.tasks.length} deadline${cell.tasks.length === 1 ? '' : 's'}`
						: ''}"
					aria-pressed={cell.key === selectedKey}
					onclick={() => selectDay(cell.key)}
				>
					<span class="num">{cell.day}</span>
					{#if cell.tasks.length}
						<ul class="marks">
							{#each cell.tasks.slice(0, 3) as task (task.id)}
								<li class="chip">
									<span class="dot" style={`background: ${colorForTask(task.id ?? 0)}`}></span>
									<span class="chip-name">{task.name}</span>
								</li>
							{/each}
							{#if cell.tasks.length > 3}
								<li class="more">+{cell.tasks.length - 3}</li>
							{/if}
						</ul>
						<div class="dots" aria-hidden="true">
							{#each cell.tasks.slice(0, 4) as task (task.id)}
								<span class="dot" style={`background: ${colorForTask(task.id ?? 0)}`}></span>
							{/each}
						</div>
					{/if}
				</button>
			{/each}
		</div>
	</div>

	<aside class="day-panel surface-panel" aria-live="polite">
		<p class="day-kicker">{selectedKey === todayKey ? 'Today' : 'Selected'}</p>
		<h3 class="day-title">{selectedLabel}</h3>

		{#if selectedTasks.length}
			<ul class="task-list">
				{#each selectedTasks as task (task.id)}
					{@const u = urgency(task)}
					<li class="task" class:near={u === 'near'} class:tight={u === 'tight' || u === 'late'}>
						<span class="dot lg" style={`background: ${colorForTask(task.id ?? 0)}`}></span>
						<div class="task-body">
							<p class="task-name">{task.name}</p>
							<p class="task-meta">
								{#if task.deadline}
									{formatDeadlineRemaining(task.deadline)}
								{/if}
								· {formatDuration(task.remainingMs)} needed
							</p>
						</div>
						<p class="task-remain">{formatDuration(task.remainingMs)}</p>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="empty">Nothing due this day.</p>
		{/if}
	</aside>
</div>

<style>
	.cal-shell {
		display: grid;
		gap: 1rem;
	}

	@media (min-width: 900px) {
		.cal-shell {
			grid-template-columns: minmax(0, 1.55fr) minmax(16rem, 0.85fr);
			align-items: start;
			gap: 1.15rem;
		}
	}

	.calendar {
		padding: 1.15rem 1.2rem 1.25rem;
		overflow: hidden;
	}

	.cal-head {
		display: grid;
		grid-template-columns: 2.5rem 1fr 2.5rem;
		align-items: center;
		gap: 0.5rem;
		margin-bottom: 1.1rem;
	}

	.title-block {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.2rem;
		text-align: center;
	}

	.month-title {
		margin: 0;
		font-family: var(--font-display);
		font-size: clamp(1.35rem, 2.5vw, 1.7rem);
		font-weight: 500;
		letter-spacing: 0.01em;
		color: var(--text);
	}

	.today-link {
		border: none;
		background: transparent;
		padding: 0.15rem 0.4rem;
		font-family: var(--font-ui);
		font-size: 0.78rem;
		color: var(--matcha);
		cursor: pointer;
		border-radius: 999px;
		transition:
			background 0.35s var(--ease-water),
			color 0.35s var(--ease-water);
	}

	.today-link:hover {
		background: color-mix(in srgb, var(--matcha) 14%, transparent);
	}

	.nav-btn {
		width: 2.5rem;
		height: 2.5rem;
		border: none;
		border-radius: 999px;
		background: color-mix(in srgb, var(--clay) 8%, transparent);
		color: var(--text);
		font-size: 1.45rem;
		line-height: 1;
		cursor: pointer;
		transition:
			background 0.35s var(--ease-water),
			transform 0.2s var(--ease-water);
	}

	.nav-btn:hover {
		background: color-mix(in srgb, var(--indigo) 16%, transparent);
	}

	.nav-btn:active {
		transform: scale(0.96);
	}

	.weekdays {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 0.35rem;
		margin-bottom: 0.45rem;
		padding: 0 0.15rem;
	}

	.weekdays span {
		text-align: center;
		font-family: var(--font-ui);
		font-size: 0.72rem;
		color: var(--text-muted);
		letter-spacing: 0.02em;
	}

	.grid {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 0.35rem;
	}

	.day {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: 0.25rem;
		min-height: 4.4rem;
		padding: 0.4rem 0.35rem 0.4rem;
		border: 1px solid transparent;
		border-radius: 0.95rem;
		background: color-mix(in srgb, var(--bg) 55%, transparent);
		color: var(--text);
		cursor: pointer;
		text-align: left;
		transition:
			background 0.35s var(--ease-water),
			border-color 0.35s var(--ease-water),
			transform 0.2s var(--ease-water),
			box-shadow 0.35s var(--ease-water);
	}

	.day:hover {
		background: color-mix(in srgb, var(--indigo) 8%, var(--surface));
	}

	.day:active {
		transform: scale(0.96);
	}

	.day.out {
		opacity: 0.38;
	}

	.day.today {
		border-color: color-mix(in srgb, var(--matcha) 45%, transparent);
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--matcha) 18%, transparent);
	}

	.day.selected {
		background: var(--surface);
		border-color: color-mix(in srgb, var(--clay) 22%, transparent);
		box-shadow: var(--shadow-soft);
		opacity: 1;
	}

	.day.has.near:not(.selected) {
		background: color-mix(in srgb, var(--sakura) 10%, var(--bg));
	}

	.day.has.tight:not(.selected) {
		background: color-mix(in srgb, var(--sakura) 18%, var(--bg));
	}

	.num {
		font-family: var(--font-display);
		font-size: 0.95rem;
		font-weight: 500;
		line-height: 1;
		padding-left: 0.1rem;
	}

	.day.today .num {
		color: var(--matcha);
	}

	.marks {
		list-style: none;
		margin: 0;
		padding: 0;
		display: none;
		flex-direction: column;
		gap: 0.15rem;
		min-width: 0;
	}

	.chip {
		display: flex;
		align-items: center;
		gap: 0.28rem;
		min-width: 0;
	}

	.chip-name {
		font-size: 0.62rem;
		line-height: 1.2;
		color: var(--text);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.more {
		font-size: 0.6rem;
		color: var(--text-muted);
		padding-left: 0.75rem;
	}

	.dots {
		display: flex;
		flex-wrap: wrap;
		gap: 0.2rem;
		padding-left: 0.1rem;
		margin-top: auto;
	}

	.dot {
		width: 0.4rem;
		height: 0.4rem;
		border-radius: 999px;
		flex-shrink: 0;
	}

	.dot.lg {
		width: 0.65rem;
		height: 0.65rem;
		margin-top: 0.35rem;
	}

	@media (min-width: 720px) {
		.day {
			min-height: 5.6rem;
			padding: 0.45rem 0.4rem 0.4rem;
		}

		.marks {
			display: flex;
		}

		.dots {
			display: none;
		}
	}

	.day-panel {
		padding: 1.25rem 1.3rem 1.35rem;
	}

	.day-kicker {
		margin: 0 0 0.2rem;
		font-family: var(--font-ui);
		font-size: 0.75rem;
		color: var(--matcha);
	}

	.day-title {
		margin: 0 0 1rem;
		font-family: var(--font-display);
		font-size: 1.25rem;
		font-weight: 500;
	}

	.task-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.65rem;
	}

	.task {
		display: grid;
		grid-template-columns: 0.65rem minmax(0, 1fr) auto;
		gap: 0.65rem;
		padding: 0.7rem 0.75rem;
		border-radius: 1rem;
		background: color-mix(in srgb, var(--bg) 70%, transparent);
		border-left: 3px solid color-mix(in srgb, var(--indigo) 40%, transparent);
	}

	.task.near {
		border-left-color: color-mix(in srgb, var(--sakura) 55%, transparent);
	}

	.task.tight {
		border-left-color: color-mix(in srgb, var(--sakura) 85%, #a14d4d);
		background: color-mix(in srgb, var(--sakura) 12%, var(--surface));
	}

	.task-body {
		min-width: 0;
	}

	.task-name {
		margin: 0 0 0.2rem;
		font-size: 0.95rem;
		line-height: 1.3;
	}

	.task-meta {
		margin: 0;
		font-size: 0.78rem;
		color: var(--text-muted);
	}

	.task-remain {
		margin: 0;
		font-family: var(--font-display);
		font-size: 0.95rem;
		white-space: nowrap;
		align-self: center;
	}

	.empty {
		margin: 0;
		color: var(--text-muted);
		font-size: 0.92rem;
		line-height: 1.45;
	}
</style>
