<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import IconBreak from '#lib/components/icons/IconBreak.svelte';
	import IconPlay from '#lib/components/icons/IconPlay.svelte';
	import { colorForTask } from '#lib/task-colors';
	import {
		getActiveTimer,
		getTask,
		listActiveTasks,
		listSlotsForDate,
		orderTasksBySchedule,
		type Task
	} from '#lib/db';
	import { formatDuration, formatMinOfDay, toDateKey } from '#lib/format';
	import { prefs } from '#lib/stores/preferences.svelte';
	import {
		elapsedSince,
		resumeFromBreak,
		rolloverToNext,
		startTimer,
		stopTimer,
		switchToTask,
		takeBreak
	} from '#lib/timer';

	type FocusSlot = {
		id: number;
		taskId: number;
		name: string;
		notes: string;
		startMin: number;
		endMin: number;
	};

	const RING_R = 104;
	const RING_C = 2 * Math.PI * RING_R;

	let tasks = $state<Task[]>([]);
	let clockSlots = $state<FocusSlot[]>([]);
	let selectedId = $state<number | null>(null);
	let activeTask = $state<Task | null>(null);
	let timerStart = $state<number | null>(null);
	let onBreak = $state(false);
	let elapsedMs = $state(0);
	let now = $state(new Date());
	let tickId: ReturnType<typeof setInterval> | null = null;
	let busy = $state(false);
	let switchNote = $state('');

	const running = $derived(timerStart != null && !onBreak);
	const canSwitch = $derived(running || onBreak);
	const hour12 = $derived(prefs.hourFormat === '12');
	const nowMin = $derived(now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60);

	const orderedTasks = $derived(orderTasksBySchedule(tasks, clockSlots));
	const sortedSlots = $derived([...clockSlots].sort((a, b) => a.startMin - b.startMin));

	const currentSlot = $derived(
		sortedSlots.find((s) => nowMin >= s.startMin && nowMin < s.endMin) ?? null
	);

	const nextSlot = $derived(
		sortedSlots.find((s) => s.startMin > nowMin) ?? null
	);

	const greeting = $derived.by(() => {
		const h = now.getHours();
		const base = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
		const name = prefs.displayName.trim();
		return name ? `${base}, ${name}.` : `${base}.`;
	});

	const dateLabel = $derived.by(() => {
		const weekday = now.toLocaleDateString(undefined, { weekday: 'long' });
		const rest = now.toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
		return `${weekday} · ${rest}`;
	});

	const timeParts = $derived.by(() => {
		const h24 = now.getHours();
		const m = String(now.getMinutes()).padStart(2, '0');
		const s = String(now.getSeconds()).padStart(2, '0');
		if (!hour12) {
			return { hour: String(h24).padStart(2, '0'), minute: m, second: s, period: '' };
		}
		const period = h24 >= 12 ? 'PM' : 'AM';
		const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
		return { hour: String(h12), minute: m, second: s, period };
	});

	/** Wall-clock offset so the CSS orbit stays continuous and synced. */
	let secOffset = $state(0);

	function syncSecOrbit() {
		const n = new Date();
		secOffset = n.getSeconds() + n.getMilliseconds() / 1000;
	}

	/** What the "Now" card is about: live timer task, else the current schedule block. */
	const nowTitle = $derived(
		onBreak
			? (activeTask?.name ?? 'On break')
			: running
				? (activeTask?.name ?? 'Focus')
				: (currentSlot?.name ?? activeTask?.name ?? 'Nothing scheduled')
	);

	const nowSub = $derived.by(() => {
		if (onBreak) return 'On break · work so far is saved';
		if (running && currentSlot && currentSlot.taskId === selectedId) {
			const inMins = Math.max(0, Math.floor(nowMin - currentSlot.startMin));
			return `${formatMinOfDay(currentSlot.startMin, hour12)} – ${formatMinOfDay(currentSlot.endMin, hour12)} · ${inMins} minute${inMins === 1 ? '' : 's'} in`;
		}
		if (running) {
			return `Focusing · ${formatDuration(elapsedMs)} elapsed`;
		}
		if (currentSlot) {
			const inMins = Math.max(0, Math.floor(nowMin - currentSlot.startMin));
			return `${formatMinOfDay(currentSlot.startMin, hour12)} – ${formatMinOfDay(currentSlot.endMin, hour12)} · ${inMins} minute${inMins === 1 ? '' : 's'} in`;
		}
		if (nextSlot) {
			const until = Math.max(1, Math.ceil(nextSlot.startMin - nowMin));
			return `Free until ${formatMinOfDay(nextSlot.startMin, hour12)} · ${until}m`;
		}
		return 'No blocks left today';
	});

	const ringMinutes = $derived.by(() => {
		if (running && activeTask) {
			return Math.max(0, Math.round(Math.max(0, activeTask.remainingMs - elapsedMs) / 60000));
		}
		if (currentSlot) {
			return Math.max(0, Math.ceil(currentSlot.endMin - nowMin));
		}
		if (activeTask) {
			return Math.max(0, Math.round(activeTask.remainingMs / 60000));
		}
		return 0;
	});

	const ringProgress = $derived.by(() => {
		if (running && activeTask && activeTask.totalRequiredMs > 0) {
			const left = Math.max(0, activeTask.remainingMs - elapsedMs);
			return Math.min(1, left / activeTask.totalRequiredMs);
		}
		if (currentSlot) {
			const total = Math.max(1, currentSlot.endMin - currentSlot.startMin);
			const left = Math.max(0, currentSlot.endMin - nowMin);
			return Math.min(1, left / total);
		}
		return 0;
	});

	const ringDash = $derived(`${(ringProgress * RING_C).toFixed(1)} ${RING_C.toFixed(1)}`);

	const nextTitle = $derived(nextSlot?.name ?? 'Nothing next');
	const nextWhen = $derived(
		nextSlot ? formatMinOfDay(nextSlot.startMin, hour12) : '—'
	);
	const nextDuration = $derived(
		nextSlot
			? formatDuration((nextSlot.endMin - nextSlot.startMin) * 60000)
			: ''
	);
	const nextBlurb = $derived.by(() => {
		if (!nextSlot) return 'The rest of the day is open.';
		const until = Math.max(1, Math.ceil(nextSlot.startMin - nowMin));
		if (currentSlot || running) {
			return `Begins in ${until} minute${until === 1 ? '' : 's'}.`;
		}
		return `Starts in ${until} minute${until === 1 ? '' : 's'}.`;
	});

	const nowNotes = $derived.by(() => {
		if (running || onBreak) return (activeTask?.notes ?? '').trim();
		if (currentSlot?.notes.trim()) return currentSlot.notes.trim();
		return (activeTask?.notes ?? '').trim();
	});

	const nextNotes = $derived((nextSlot?.notes ?? '').trim());

	/** Timeline window: from now (or first remaining slot) through the last remaining slot. */
	const timeline = $derived.by(() => {
		const remaining = sortedSlots.filter((s) => s.endMin > nowMin);
		if (!remaining.length) return null;

		const start = Math.min(nowMin, remaining[0]!.startMin);
		const end = remaining[remaining.length - 1]!.endMin;
		const span = Math.max(end - start, 1);
		const hours: number[] = [];
		const firstHour = Math.ceil(start / 60) * 60;
		for (let t = firstHour; t <= end; t += 60) hours.push(t);

		return {
			start,
			end,
			span,
			hours,
			nowPct: ((nowMin - start) / span) * 100,
			blocks: remaining.map((s) => {
				const left = Math.max(s.startMin, start);
				const right = Math.min(s.endMin, end);
				return {
					...s,
					leftPct: ((left - start) / span) * 100,
					widthPct: (Math.max(right - left, 1) / span) * 100,
					donePct:
						s.startMin < nowMin
							? (Math.min(nowMin, s.endMin) - s.startMin) / Math.max(s.endMin - s.startMin, 1)
							: 0
				};
			})
		};
	});

	async function loadClockSlots() {
		const date = toDateKey();
		const raw = await listSlotsForDate(date);
		const views: FocusSlot[] = [];
		for (const slot of raw) {
			if (slot.id == null) continue;
			const task = await getTask(slot.taskId);
			if (!task || task.deletedAt) continue;
			views.push({
				id: slot.id,
				taskId: slot.taskId,
				name: task.name,
				notes: task.notes ?? '',
				startMin: slot.startMin,
				endMin: slot.endMin
			});
		}
		clockSlots = views;
	}

	async function refresh() {
		tasks = await listActiveTasks();
		await loadClockSlots();
		const timer = await getActiveTimer();
		const q = Number(page.url.searchParams.get('task') || '');
		if (timer) {
			selectedId = timer.taskId;
			activeTask = (await getTask(timer.taskId)) ?? null;
			if (timer.mode === 'break') {
				onBreak = true;
				timerStart = null;
				elapsedMs = 0;
			} else {
				onBreak = false;
				timerStart = timer.startTime;
				elapsedMs = elapsedSince(timer.startTime);
			}
		} else {
			onBreak = false;
			timerStart = null;
			elapsedMs = 0;
			const bySchedule = orderTasksBySchedule(tasks, clockSlots);
			const preferred =
				(q && tasks.find((t) => t.id === q)?.id) || selectedId || bySchedule[0]?.id || null;
			selectedId = preferred;
			activeTask = preferred ? ((await getTask(preferred)) ?? null) : null;
		}
	}

	function startTicking() {
		if (tickId) clearInterval(tickId);
		tickId = setInterval(() => {
			now = new Date();
			if (timerStart != null && !onBreak) elapsedMs = elapsedSince(timerStart);
		}, 250);
	}

	onMount(() => {
		syncSecOrbit();
		startTicking();
		const onVis = () => {
			if (document.visibilityState === 'visible') syncSecOrbit();
		};
		document.addEventListener('visibilitychange', onVis);
		return () => {
			if (tickId) clearInterval(tickId);
			document.removeEventListener('visibilitychange', onVis);
		};
	});

	$effect(() => {
		page.url.searchParams.get('task');
		void refresh();
	});

	async function onSelect(id: number) {
		if (busy) return;

		if (canSwitch && id !== selectedId) {
			busy = true;
			try {
				const { previous } = await switchToTask(id);
				if (previous && previous.loggedMs > 0) {
					const mins = Math.max(1, Math.round(previous.loggedMs / 60000));
					switchNote = `Saved ${mins}m on “${previous.task.name}”. Now on the next task.`;
				} else {
					switchNote = 'Switched tasks.';
				}
				await refresh();
			} finally {
				busy = false;
			}
			return;
		}

		if (running || onBreak) return;
		selectedId = id;
		activeTask = (await getTask(id)) ?? null;
		switchNote = '';
	}

	async function onStart() {
		if (!selectedId || busy) return;
		busy = true;
		switchNote = '';
		try {
			await startTimer(selectedId);
			await refresh();
		} finally {
			busy = false;
		}
	}

	async function onStop() {
		if (busy) return;
		busy = true;
		switchNote = '';
		try {
			await stopTimer();
			await refresh();
		} finally {
			busy = false;
		}
	}

	async function onBreakToggle() {
		if (busy) return;
		busy = true;
		switchNote = '';
		try {
			if (onBreak) await resumeFromBreak();
			else await takeBreak();
			await refresh();
		} finally {
			busy = false;
		}
	}

	async function onRollover() {
		if (busy) return;
		busy = true;
		switchNote = '';
		try {
			const result = await rolloverToNext();
			await refresh();
			if (result.newTaskId) {
				selectedId = result.newTaskId;
				activeTask = (await getTask(result.newTaskId)) ?? null;
			}
		} finally {
			busy = false;
		}
	}

</script>

<section class="focus">
	<header class="greeting">
		<div>
			<p class="lbl">{dateLabel}</p>
			<h1 class="hello">{greeting}</h1>
		</div>
		<p class="clocklet" aria-live="polite">
			<span class="clock-digits"
				>{timeParts.hour}<span class="colon">:</span>{timeParts.minute}<span class="colon">:</span
				>{timeParts.second}</span
			>{#if timeParts.period}<span class="ampm"> {timeParts.period}</span>{/if}
		</p>
	</header>

	<div class="grid">
		<section class="card hero" aria-label="Now">
			<div class="hero-copy">
				<p class="lbl status">
					<span class="dot live" class:idle={!running && !onBreak && !currentSlot} aria-hidden="true"
					></span>
					{#if onBreak}
						Break
					{:else if running}
						Now
					{:else if currentSlot}
						Now
					{:else}
						Ready
					{/if}
				</p>
				<h2 class="hero-title">{nowTitle}</h2>
				<p class="hero-sub">{nowSub}</p>
				{#if nowNotes}
					<p class="task-notes">{nowNotes}</p>
				{/if}

				<div class="actions">
					{#if running}
						<button type="button" class="btn break" disabled={busy} onclick={onBreakToggle}>
							<IconBreak size={18} />
							Break
						</button>
						<button type="button" class="btn sakura" disabled={busy} onclick={onStop}>Stop</button>
						<button type="button" class="btn matcha" disabled={busy} onclick={onRollover}
							>Move to next</button
						>
					{:else if onBreak}
						<button type="button" class="btn matcha resume" disabled={busy} onclick={onBreakToggle}>
							<IconPlay size={15} />
							Resume
						</button>
						<button type="button" class="btn sakura" disabled={busy} onclick={onStop}>End</button>
					{:else}
						<button
							type="button"
							class="btn matcha"
							disabled={!selectedId || busy}
							onclick={onStart}>Start</button
						>
						{#if !tasks.length}
							<button type="button" class="btn ghost" onclick={() => goto('/tasks')}>Add a task</button
							>
						{/if}
					{/if}
				</div>

				{#if onBreak}
					<p class="note">Work so far is saved as its own segment. Resume continues the same task.</p>
				{/if}
				{#if canSwitch}
					<p class="note">Tap a task below to pause this one and jump — time is logged per task.</p>
				{/if}
				{#if switchNote}
					<p class="note ok">{switchNote}</p>
				{/if}
			</div>

			<div class="ring-wrap">
				<svg
					class="ring"
					viewBox="0 0 260 260"
					width="260"
					height="260"
					role="img"
					aria-label="{ringMinutes} minutes left"
				>
					<circle class="halo" cx="130" cy="130" r="122" fill="none" />
					<circle
						cx="130"
						cy="130"
						r={RING_R}
						fill="none"
						stroke="var(--ring-track)"
						stroke-width="10"
						stroke-linecap="round"
					/>
					<circle
						cx="130"
						cy="130"
						r={RING_R}
						fill="none"
						stroke="var(--ring-fill)"
						stroke-width="10"
						stroke-linecap="round"
						stroke-dasharray={ringDash}
						transform="rotate(-90 130 130)"
					/>
					<g
						class="sec"
						aria-hidden="true"
						style={`animation-delay: ${-secOffset}s`}
					>
						<circle class="ripple" cx="130" cy="8" r="3.5" fill="#b9696b" />
						<circle cx="130" cy="8" r="3.5" fill="#b9696b" />
					</g>
					<text x="130" y="134" text-anchor="middle" class="ring-num">{ringMinutes}</text>
					<text x="130" y="164" text-anchor="middle" class="ring-lbl">MIN LEFT</text>
				</svg>
			</div>
		</section>

		<section class="card next" aria-label="Next">
			<div>
				<p class="lbl status">
					<span class="dot next-dot" aria-hidden="true"></span>
					Next{#if nextSlot} · {nextWhen}{/if}
				</p>
				<h2 class="next-title">{nextTitle}</h2>
				{#if nextDuration}
					<p class="hero-sub">{nextDuration}</p>
				{/if}
				{#if nextNotes}
					<p class="task-notes">{nextNotes}</p>
				{/if}
			</div>
			<p class="next-blurb">{nextBlurb}</p>
		</section>
	</div>

	{#if timeline}
		<section class="card day" aria-label="The day">
			<div class="day-head">
				<p class="lbl">The day, from here</p>
				<p class="day-hint">scroll the schedule for the rest</p>
			</div>
			<div class="timeline" style={`--now: ${timeline.nowPct}%`}>
				{#each timeline.blocks as block (block.id)}
					<div
						class="block"
						style={`left: ${block.leftPct}%; width: ${block.widthPct}%; --tint: ${colorForTask(block.taskId)}; --done: ${block.donePct * 100}%`}
						title="{block.name}: {formatMinOfDay(block.startMin, hour12)} – {formatMinOfDay(
							block.endMin,
							hour12
						)}"
					>
						{#if block.donePct > 0}
							<span class="done" aria-hidden="true"></span>
						{/if}
						<span class="block-name">{block.name}</span>
					</div>
				{/each}
				<div class="now-line" aria-hidden="true"></div>
				<span class="now-tag">now</span>
			</div>
			<div class="hour-labels">
				{#each timeline.hours as h}
					<span style={`left: ${((h - timeline.start) / timeline.span) * 100}%`}
						>{formatMinOfDay(h, hour12).replace(':00', '').replace(' ', '\u00a0')}</span
					>
				{/each}
			</div>
		</section>
	{/if}

	{#if orderedTasks.length}
		<div class="room">
			<p class="lbl">Whenever there is room</p>
			<div class="chips">
				{#each orderedTasks as task (task.id)}
					<button
						type="button"
						class="chip"
						class:selected={selectedId === task.id}
						class:switchable={canSwitch && selectedId !== task.id}
						disabled={busy}
						onclick={() => onSelect(task.id!)}
					>
						<span class="dot" style={`background: ${colorForTask(task.id!)}`} aria-hidden="true"
						></span>
						<span class="chip-name">
							{task.name}
							{#if canSwitch && selectedId !== task.id}
								<small>Switch here</small>
							{/if}
						</span>
						<span class="chip-meta">{Math.round(task.remainingMs / 60000)}m</span>
					</button>
				{/each}
			</div>
		</div>
	{/if}
</section>

<style>
	.focus {
		--ring-track: #efebe1;
		--ring-fill: #8fa382;
		padding-bottom: 1rem;
	}

	.lbl {
		margin: 0;
		font-size: 0.75rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: var(--text-muted);
	}

	.greeting {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: flex-end;
		gap: 0.75rem 1.25rem;
		margin: 0.25rem 0 1.75rem;
	}

	.hello {
		margin: 0.55rem 0 0;
		font-family: var(--font-display);
		font-weight: 400;
		font-size: clamp(2rem, 5vw, 2.75rem);
		line-height: 1.15;
		letter-spacing: 0;
	}

	.clocklet {
		margin: 0;
		font-family: var(--font-display);
		font-size: clamp(1.15rem, 2.5vw, 1.35rem);
		color: var(--text-muted);
		font-variant-numeric: tabular-nums;
	}

	.clock-digits {
		font-variant-numeric: tabular-nums;
	}

	.colon {
		display: inline-block;
		animation: colon 2s ease-in-out infinite;
	}

	@keyframes colon {
		0%,
		100% {
			opacity: 1;
		}
		50% {
			opacity: 0.25;
		}
	}

	.ampm {
		font-size: 0.72em;
	}

	.grid {
		display: grid;
		grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr);
		gap: 1.25rem;
	}

	.card {
		background: var(--surface);
		border-radius: 2rem;
		box-shadow: var(--shadow-paper);
	}

	.hero {
		padding: clamp(1.35rem, 3vw, 2.5rem);
		display: flex;
		gap: clamp(1.25rem, 3vw, 2rem);
		align-items: center;
		justify-content: space-between;
	}

	.hero-copy {
		min-width: 0;
		flex: 1;
	}

	.status {
		display: flex;
		align-items: center;
		gap: 0.65rem;
	}

	.dot {
		width: 0.5rem;
		height: 0.5rem;
		border-radius: 50%;
		flex-shrink: 0;
		display: inline-block;
	}

	.dot.live {
		background: #8fa382;
	}

	.dot.live.idle {
		background: color-mix(in srgb, var(--text-muted) 55%, transparent);
	}

	.dot.next-dot {
		background: #86a082;
	}

	.hero-title {
		margin: 1rem 0 0.4rem;
		font-family: var(--font-display);
		font-weight: 400;
		font-size: clamp(1.65rem, 3.5vw, 2.35rem);
		line-height: 1.2;
	}

	.hero-sub {
		margin: 0;
		color: var(--text-muted);
		font-size: 0.95rem;
		line-height: 1.45;
	}

	.task-notes {
		margin: 0.65rem 0 0;
		color: var(--text-muted);
		font-size: 0.88rem;
		line-height: 1.45;
		white-space: pre-wrap;
		max-width: 36rem;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.65rem;
		margin-top: 1.75rem;
	}

	.actions :global(.btn) {
		min-height: 3rem;
		padding: 0 1.35rem;
		font-size: 0.95rem;
	}

	.actions :global(.btn.break),
	.actions :global(.btn.resume) {
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
		background: color-mix(in srgb, var(--indigo) 16%, transparent);
		color: var(--text);
	}

	.actions :global(.btn.break:hover:not(:disabled)),
	.actions :global(.btn.resume:hover:not(:disabled)) {
		background: color-mix(in srgb, var(--indigo) 26%, transparent);
	}

	.actions :global(.btn.resume) {
		background: color-mix(in srgb, var(--matcha) 32%, transparent);
	}

	.note {
		margin: 0.9rem 0 0;
		color: var(--text-muted);
		font-size: 0.86rem;
		line-height: 1.45;
	}

	.note.ok {
		color: var(--matcha);
	}

	.ring-wrap {
		flex: none;
		width: min(100%, 16.25rem);
		aspect-ratio: 1;
		border: 0;
		outline: none;
		box-shadow: none;
		background: transparent;
		overflow: visible;
	}

	.ring {
		display: block;
		width: 100%;
		height: 100%;
		border: 0 !important;
		outline: none !important;
		box-shadow: none;
		background: transparent;
		overflow: visible;
	}

	.halo {
		stroke: #d3dcc8;
		stroke-width: 1.5;
		transform-box: fill-box;
		transform-origin: center;
		animation: breathe 7s ease-in-out infinite;
	}

	.sec {
		transform-origin: 130px 130px;
		animation: orbit 60s linear infinite;
	}

	.ripple {
		transform-box: fill-box;
		transform-origin: center;
		animation: ripple 4s ease-out infinite;
	}

	@keyframes breathe {
		0%,
		100% {
			transform: scale(1);
			opacity: 0.5;
		}
		50% {
			transform: scale(1.035);
			opacity: 0.9;
		}
	}

	@keyframes orbit {
		to {
			transform: rotate(360deg);
		}
	}

	@keyframes ripple {
		0% {
			transform: scale(1);
			opacity: 0.7;
		}
		100% {
			transform: scale(4.5);
			opacity: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.halo,
		.sec,
		.ripple,
		.colon {
			animation: none;
		}
	}

	.ring-num {
		font-family: var(--font-display);
		font-size: 64px;
		fill: var(--text);
	}

	.ring-lbl {
		font-family: var(--font-ui);
		font-size: 13px;
		letter-spacing: 0.16em;
		fill: var(--text-muted);
	}

	.next {
		padding: clamp(1.35rem, 3vw, 2rem);
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		gap: 1.5rem;
		min-height: 100%;
	}

	.next-title {
		margin: 0.9rem 0 0.35rem;
		font-family: var(--font-display);
		font-weight: 400;
		font-size: clamp(1.35rem, 2.5vw, 1.75rem);
		line-height: 1.25;
	}

	.next-blurb {
		margin: 0;
		color: var(--text-muted);
		font-size: 0.9rem;
		line-height: 1.6;
		border-top: 1px solid color-mix(in srgb, var(--clay) 12%, transparent);
		padding-top: 1.15rem;
	}

	.day {
		margin-top: 1.25rem;
		padding: clamp(1.25rem, 3vw, 2rem) clamp(1.25rem, 3vw, 2.5rem) 1.5rem;
		overflow: hidden;
	}

	.day-head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 0.75rem;
		margin-bottom: 1.5rem;
	}

	.day-hint {
		margin: 0;
		font-size: 0.82rem;
		color: var(--text-muted);
	}

	.timeline {
		position: relative;
		height: 4rem;
		min-width: 0;
		overflow-x: auto;
	}

	.block {
		position: absolute;
		top: 0;
		height: 4rem;
		border-radius: 1.15rem;
		background: color-mix(in srgb, var(--tint) 28%, #fffdf9);
		overflow: hidden;
		display: flex;
		align-items: center;
		padding: 0 1rem;
		box-sizing: border-box;
		font-size: 0.88rem;
		color: var(--text);
		min-width: 0;
	}

	.done {
		position: absolute;
		inset: 0 auto 0 0;
		width: var(--done);
		background: color-mix(in srgb, var(--tint) 42%, #cfc5e0);
		opacity: 0.55;
	}

	.block-name {
		position: relative;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		max-width: 100%;
	}

	.now-line {
		position: absolute;
		left: var(--now);
		top: -0.55rem;
		width: 2px;
		height: calc(4rem + 1.1rem);
		background: #b9696b;
		border-radius: 2px;
		transform: translateX(-50%);
		z-index: 2;
	}

	.now-tag {
		position: absolute;
		left: var(--now);
		top: -1.45rem;
		transform: translateX(-50%);
		font-size: 0.75rem;
		font-weight: 500;
		color: #8c4a4c;
		z-index: 2;
	}

	.hour-labels {
		position: relative;
		height: 1.25rem;
		margin-top: 0.85rem;
		font-size: 0.75rem;
		color: var(--text-muted);
	}

	.hour-labels span {
		position: absolute;
		transform: translateX(-50%);
		white-space: nowrap;
	}

	.room {
		margin-top: 2rem;
	}

	.room > .lbl {
		margin-bottom: 0.85rem;
	}

	.chips {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(13.5rem, 1fr));
		gap: 0.7rem;
	}

	.chip {
		display: flex;
		align-items: center;
		gap: 0.65rem;
		padding: 0.85rem 1.1rem;
		border-radius: 1.15rem;
		background: var(--surface);
		border: 1px dashed color-mix(in srgb, var(--clay) 22%, transparent);
		font-size: 0.9rem;
		min-height: 2.75rem;
		box-sizing: border-box;
		cursor: pointer;
		color: var(--text);
		text-align: left;
		transition:
			border-color 0.35s var(--ease-water),
			background 0.35s var(--ease-water);
	}

	.chip:hover:not(:disabled) {
		border-color: color-mix(in srgb, var(--indigo) 35%, transparent);
	}

	.chip.selected {
		border-style: solid;
		border-color: color-mix(in srgb, var(--matcha) 45%, transparent);
		background: color-mix(in srgb, var(--matcha) 10%, var(--surface));
	}

	.chip.switchable {
		border-color: color-mix(in srgb, var(--indigo) 30%, transparent);
	}

	.chip:disabled {
		opacity: 0.55;
		cursor: wait;
	}

	.chip-name {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 0.1rem;
	}

	.chip-name small {
		font-size: 0.72rem;
		color: var(--indigo);
	}

	.chip-meta {
		color: var(--text-muted);
		font-variant-numeric: tabular-nums;
		flex-shrink: 0;
	}

	@media (max-width: 820px) {
		.grid {
			grid-template-columns: 1fr;
		}

		.hero {
			flex-direction: column;
			align-items: stretch;
		}

		.ring-wrap {
			align-self: center;
			width: min(100%, 14rem);
		}

		.next {
			min-height: 0;
		}
	}

	@media (max-width: 520px) {
		.greeting {
			margin-bottom: 1.25rem;
		}

		.day-head {
			flex-direction: column;
			align-items: flex-start;
		}

		.actions :global(.btn) {
			flex: 1 1 auto;
		}
	}
</style>
