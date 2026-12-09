<script lang="ts">
	import { onMount } from 'svelte';
	import { formatDeadlineRemaining, formatMinOfDay, snapMin, toDateKey } from '../format';
	import { slotsOverlap, type ScheduleSlot, type Task } from '../db';
	import { prefs } from '../stores/preferences.svelte';
	import { colorForTask } from '../task-colors';
	import IconBreak from './icons/IconBreak.svelte';
	import IconPlay from './icons/IconPlay.svelte';
	import IconTrash from './icons/IconTrash.svelte';

	const DAY_START = 6 * 60;
	const DAY_END = 22 * 60;
	const PX_PER_MIN = 1.2;
	const SNAP = 15;
	const BREAK_SNAP = 5;
	const DEFAULT_PLACE = 9 * 60;
	/** Show dashed “Open” markers for gaps at least this long. */
	const OPEN_GAP_MIN = 15;
	/** Visual breathing room between adjacent blocks (px). */
	const BLOCK_GAP = 18;

	export type SlotView = ScheduleSlot & {
		name: string;
		deadline: string | null;
		notes: string;
	};

	let {
		date,
		slots = [],
		tasks = [],
		preferredTaskId = null,
		activeTaskId = null,
		daySummary = {
			plannedLabel: '0m',
			rangeLabel: 'Nothing planned yet.',
			openNote: 'The day is open.',
			empty: true
		},
		onMove,
		onCreate,
		onRemove,
		onSplitBreak,
		onStart,
		onNotesChange
	}: {
		date: string;
		slots?: SlotView[];
		tasks?: Task[];
		preferredTaskId?: number | null;
		activeTaskId?: number | null;
		daySummary?: {
			plannedLabel: string;
			rangeLabel: string;
			openNote: string;
			empty: boolean;
		};
		onMove: (id: number, startMin: number, endMin: number) => void | Promise<void>;
		onCreate: (taskId: number, startMin: number, endMin: number) => void | Promise<void>;
		onRemove: (id: number) => void | Promise<void>;
		onSplitBreak: (id: number, breakAtMin: number) => void | Promise<void>;
		onStart: (taskId: number) => void | Promise<void>;
		onNotesChange: (taskId: number, notes: string) => void | Promise<void>;
	} = $props();

	type PoolItem = {
		id: string;
		taskId: number;
		name: string;
		durationMin: number;
		deadline: string | null;
		notes: string;
	};

	let selectedTaskId = $state<number | null>(null);
	let draggingId = $state<number | null>(null);
	let dragOffsetY = $state(0);
	let previewStart = $state<number | null>(null);
	let dropAura = $state(false);
	let placing = $state<{
		taskId: number;
		name: string;
		durationMin: number;
		x: number;
		y: number;
	} | null>(null);

	let breakPickId = $state<number | null>(null);
	let breakCursor = $state<{
		min: number;
		x: number;
		y: number;
		valid: boolean;
	} | null>(null);

	let now = $state(new Date());
	let tickId: ReturnType<typeof setInterval> | null = null;
	let dayScrollEl = $state<HTMLDivElement | null>(null);
	let lastScrollDate = $state<string | null>(null);

	let notesTaskId = $state<number | null>(null);
	let notesDraft = $state('');
	let notesFocused = $state(false);
	let notesSaving = $state(false);
	let notesSaved = $state(false);

	const hour12 = $derived(prefs.hourFormat === '12');
	const fmt = (min: number) => formatMinOfDay(min, hour12);

	const gridHeight = (DAY_END - DAY_START) * PX_PER_MIN;
	const hours = $derived(
		Array.from({ length: (DAY_END - DAY_START) / 60 + 1 }, (_, i) => DAY_START + i * 60)
	);

	const nowMin = $derived(now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60);
	const isToday = $derived(date === toDateKey(now));
	const showNow = $derived(isToday && nowMin >= DAY_START && nowMin <= DAY_END);

	const pool = $derived.by(() => {
		const onDay = new Set(slots.map((s) => s.taskId));
		return tasks
			.filter((t) => t.id != null && !onDay.has(t.id))
			.map(
				(t): PoolItem => ({
					id: `task-${t.id}`,
					taskId: t.id!,
					name: t.name,
					durationMin: Math.max(SNAP, Math.round(t.remainingMs / 60000)),
					deadline: t.deadline,
					notes: t.notes ?? ''
				})
			);
	});

	const notesTask = $derived.by(() => {
		if (notesTaskId == null) return null;
		const slot = slots.find((s) => s.taskId === notesTaskId);
		if (slot) return { id: slot.taskId, name: slot.name, notes: slot.notes };
		const task = tasks.find((t) => t.id === notesTaskId);
		if (task?.id != null) return { id: task.id, name: task.name, notes: task.notes ?? '' };
		return null;
	});

	const openGaps = $derived.by(() => {
		const sorted = [...slots].sort((a, b) => a.startMin - b.startMin);
		const gaps: { startMin: number; endMin: number; key: string }[] = [];
		for (let i = 0; i < sorted.length - 1; i++) {
			const a = sorted[i]!;
			const b = sorted[i + 1]!;
			if (b.startMin - a.endMin >= OPEN_GAP_MIN) {
				gaps.push({
					startMin: a.endMin,
					endMin: b.startMin,
					key: `gap-${a.endMin}-${b.startMin}`
				});
			}
		}
		return gaps;
	});

	$effect(() => {
		if (preferredTaskId != null && pool.some((p) => p.taskId === preferredTaskId)) {
			selectedTaskId = preferredTaskId;
		}
	});

	/** Prefer midpoint of the live block; otherwise the now line. */
	function scrollTargetMin() {
		if (!isToday) return null;
		const current = slots.find((s) => nowMin >= s.startMin && nowMin < s.endMin);
		if (current) return (current.startMin + current.endMin) / 2;
		if (nowMin < DAY_START) return DAY_START;
		if (nowMin > DAY_END) return DAY_END;
		return nowMin;
	}

	function scrollTimelineToCurrent(smooth = true) {
		const el = dayScrollEl;
		const targetMin = scrollTargetMin();
		if (!el || targetMin == null) return;
		const y = topFor(targetMin);
		const top = Math.max(0, Math.min(el.scrollHeight - el.clientHeight, y - el.clientHeight / 2));
		el.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' });
	}

	onMount(() => {
		tickId = setInterval(() => {
			now = new Date();
		}, 1000);
		requestAnimationFrame(() => scrollTimelineToCurrent(false));
		return () => {
			if (tickId) clearInterval(tickId);
		};
	});

	$effect(() => {
		const d = date;
		const el = dayScrollEl;
		if (!el) return;
		if (lastScrollDate === d) return;
		const instant = lastScrollDate == null;
		lastScrollDate = d;
		// Brief delay so today's slots are usually loaded before we center.
		const t = window.setTimeout(() => scrollTimelineToCurrent(!instant), 50);
		return () => clearTimeout(t);
	});

	function topFor(min: number) {
		return (min - DAY_START) * PX_PER_MIN;
	}

	function heightFor(startMin: number, endMin: number) {
		return Math.max(SNAP * PX_PER_MIN, (endMin - startMin) * PX_PER_MIN);
	}

	/** Inset block so back-to-back slots don’t touch. */
	function blockTop(min: number) {
		return topFor(min) + BLOCK_GAP / 2;
	}

	function blockHeight(startMin: number, endMin: number) {
		return Math.max(SNAP * PX_PER_MIN - BLOCK_GAP, heightFor(startMin, endMin) - BLOCK_GAP);
	}

	function overlapsOthers(candidate: { id?: number; startMin: number; endMin: number }) {
		return slots.some((s) => s.id !== candidate.id && slotsOverlap(s, candidate));
	}

	function yToMin(clientY: number, gridEl: HTMLElement, offset = 0, increment = SNAP) {
		const rect = gridEl.getBoundingClientRect();
		const y = clientY - rect.top - offset;
		const raw = DAY_START + y / PX_PER_MIN;
		return Math.min(DAY_END - increment, Math.max(DAY_START, snapMin(raw, increment)));
	}

	function findOpenStart(durationMin: number): number {
		let start = DEFAULT_PLACE;
		while (start + durationMin <= DAY_END) {
			const end = start + durationMin;
			if (!overlapsOthers({ startMin: start, endMin: end })) return start;
			start += SNAP;
		}
		return Math.min(DEFAULT_PLACE, DAY_END - durationMin);
	}

	function placeTask(taskId: number, durationMin: number, startMin?: number) {
		const start = startMin ?? findOpenStart(durationMin);
		const end = Math.min(DAY_END, start + Math.max(SNAP, durationMin));
		selectedTaskId = null;
		void onCreate(taskId, start, end);
	}

	function canSplit(slot: SlotView) {
		return slot.endMin - slot.startMin >= SNAP * 2;
	}

	function clampBreakAt(slot: SlotView, rawMin: number) {
		const minAt = slot.startMin + SNAP;
		const maxAt = slot.endMin - SNAP;
		return Math.min(maxAt, Math.max(minAt, snapMin(rawMin, BREAK_SNAP)));
	}

	function isValidBreakAt(slot: SlotView, breakAt: number) {
		return breakAt >= slot.startMin + SNAP && breakAt <= slot.endMin - SNAP;
	}

	function cancelBreakPick() {
		breakPickId = null;
		breakCursor = null;
	}

	function startBreakPick(slot: SlotView) {
		if (!canSplit(slot)) return;
		breakPickId = slot.id!;
		breakCursor = null;
		draggingId = null;
		selectedTaskId = null;
	}

	function onBlockPointerDown(e: PointerEvent, slot: SlotView) {
		if (e.button !== 0) return;

		if (breakPickId === slot.id) {
			e.stopPropagation();
			e.preventDefault();
			const grid = (e.currentTarget as HTMLElement).closest('.day-grid') as HTMLElement;
			const raw = yToMin(e.clientY, grid, 0, BREAK_SNAP);
			const breakAt = clampBreakAt(slot, raw);
			if (!isValidBreakAt(slot, breakAt)) return;
			cancelBreakPick();
			void onSplitBreak(slot.id!, breakAt);
			return;
		}

		if (breakPickId != null) {
			cancelBreakPick();
			return;
		}

		const target = e.currentTarget as HTMLElement;
		const grid = target.closest('.day-grid') as HTMLElement;
		const rect = target.getBoundingClientRect();
		dragOffsetY = e.clientY - rect.top;
		draggingId = slot.id!;
		previewStart = slot.startMin;
		target.setPointerCapture(e.pointerId);

		const duration = slot.endMin - slot.startMin;

		function onMovePtr(ev: PointerEvent) {
			previewStart = yToMin(ev.clientY, grid, dragOffsetY);
		}

		function onUp(ev: PointerEvent) {
			target.releasePointerCapture(ev.pointerId);
			target.removeEventListener('pointermove', onMovePtr);
			target.removeEventListener('pointerup', onUp);
			const start = previewStart ?? slot.startMin;
			const end = Math.min(DAY_END, start + duration);
			draggingId = null;
			previewStart = null;
			void onMove(slot.id!, start, end);
		}

		target.addEventListener('pointermove', onMovePtr);
		target.addEventListener('pointerup', onUp);
	}

	function onBlockPointerMove(e: PointerEvent, slot: SlotView) {
		if (breakPickId !== slot.id) return;
		const grid = (e.currentTarget as HTMLElement).closest('.day-grid') as HTMLElement;
		const raw = yToMin(e.clientY, grid, 0, BREAK_SNAP);
		const breakAt = clampBreakAt(slot, raw);
		breakCursor = {
			min: breakAt,
			x: e.clientX,
			y: e.clientY,
			valid: isValidBreakAt(slot, breakAt)
		};
	}

	function onPoolPointerDown(e: PointerEvent, item: PoolItem) {
		if (e.button !== 0) return;
		if (breakPickId != null) cancelBreakPick();

		const originX = e.clientX;
		const originY = e.clientY;
		let started = false;
		const target = e.currentTarget as HTMLElement;
		target.setPointerCapture(e.pointerId);

		function onMovePtr(ev: PointerEvent) {
			const dist = Math.hypot(ev.clientX - originX, ev.clientY - originY);
			if (!started && dist < 8) return;
			started = true;
			dropAura = true;
			placing = {
				taskId: item.taskId,
				name: item.name,
				durationMin: item.durationMin,
				x: ev.clientX,
				y: ev.clientY
			};
		}

		function onUp(ev: PointerEvent) {
			target.releasePointerCapture(ev.pointerId);
			target.removeEventListener('pointermove', onMovePtr);
			target.removeEventListener('pointerup', onUp);
			const ghost = placing;
			placing = null;
			dropAura = false;

			if (!started) {
				selectedTaskId = item.taskId;
				return;
			}

			const grid = document.querySelector('.day-grid') as HTMLElement | null;
			if (!grid || !ghost) return;
			const rect = grid.getBoundingClientRect();
			if (
				ev.clientX < rect.left ||
				ev.clientX > rect.right ||
				ev.clientY < rect.top ||
				ev.clientY > rect.bottom
			) {
				return;
			}
			const start = yToMin(ev.clientY, grid, 0);
			placeTask(ghost.taskId, ghost.durationMin, start);
		}

		target.addEventListener('pointermove', onMovePtr);
		target.addEventListener('pointerup', onUp);
	}

	function onGridClick(e: MouseEvent) {
		if (breakPickId != null) {
			cancelBreakPick();
			return;
		}
		if (!selectedTaskId) return;
		const item = pool.find((p) => p.taskId === selectedTaskId);
		if (!item) return;
		const grid = e.currentTarget as HTMLElement;
		const start = yToMin(e.clientY, grid, 0);
		placeTask(item.taskId, item.durationMin, start);
	}

	function clockLabel(min: number) {
		const whole = Math.floor(min);
		return fmt(whole).replace(':00', '');
	}

	function openNotes(taskId: number) {
		notesTaskId = taskId;
		const slot = slots.find((s) => s.taskId === taskId);
		const task = tasks.find((t) => t.id === taskId);
		notesDraft = slot?.notes ?? task?.notes ?? '';
		notesFocused = false;
		notesSaved = false;
	}

	function closeNotes() {
		void persistNotes();
		notesTaskId = null;
		notesFocused = false;
	}

	$effect(() => {
		const task = notesTask;
		if (!task) return;
		if (!notesFocused) notesDraft = task.notes ?? '';
	});

	async function persistNotes() {
		const task = notesTask;
		if (!task) return;
		const next = notesDraft;
		const prev = task.notes ?? '';
		if (next === prev) return;
		notesSaving = true;
		notesSaved = false;
		try {
			await onNotesChange(task.id, next);
			notesSaved = true;
			window.setTimeout(() => {
				notesSaved = false;
			}, 1200);
		} finally {
			notesSaving = false;
		}
	}

	function onNotesKeydown(e: KeyboardEvent) {
		if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
			e.preventDefault();
			(e.currentTarget as HTMLTextAreaElement).blur();
		}
		if (e.key === 'Escape') {
			e.preventDefault();
			(e.currentTarget as HTMLTextAreaElement).blur();
			closeNotes();
		}
	}
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key === 'Escape' && breakPickId != null) cancelBreakPick();
	}}
/>

<div class="schedule">
	<aside class="side">
		<div class="card pool">
			<h2>Available</h2>
			<p class="hint">
				{#if breakPickId != null}
					Move over the highlighted block and click where the break should start. Esc to cancel.
				{:else if selectedTaskId}
					Selected — click a time on the day, or Place.
				{:else}
					Drag onto the day, or use Place. Scheduled tasks leave this list.
				{/if}
			</p>
			<div class="pool-list" role="list">
				{#each pool as item, i (item.id)}
					<div
						class="pool-item"
						class:selected={selectedTaskId === item.taskId}
						style={`--tint: ${colorForTask(item.taskId)}; --i: ${i}`}
						role="listitem"
						onpointerdown={(e) => onPoolPointerDown(e, item)}
					>
						<span class="swatch" aria-hidden="true"></span>
						<div class="pool-meta">
							<span>{item.name}</span>
							<small>
								{item.durationMin}m
								{#if item.deadline}
									· <span class="due">{formatDeadlineRemaining(item.deadline)}</span>
								{/if}
							</small>
						</div>
						<div class="pool-actions">
							<button
								type="button"
								class="notes-btn"
								class:filled={Boolean(item.notes.trim())}
								class:active={notesTaskId === item.taskId}
								onclick={(e) => {
									e.stopPropagation();
									if (notesTaskId === item.taskId) closeNotes();
									else openNotes(item.taskId);
								}}
							>
								Notes
							</button>
							<button
								type="button"
								class="place-btn"
								onclick={(e) => {
									e.stopPropagation();
									placeTask(item.taskId, item.durationMin);
								}}
							>
								Place
							</button>
						</div>
					</div>
				{:else}
					<p class="empty">All tasks are on this day.</p>
				{/each}
			</div>
		</div>

		{#if notesTask}
			<div class="card notes-card" aria-label="Notes for {notesTask.name}">
				<div class="notes-head">
					<p class="lbl">Notes</p>
					{#if notesSaving}
						<span class="notes-status">Saving…</span>
					{:else if notesSaved}
						<span class="notes-status saved">Saved</span>
					{:else}
						<span class="notes-for">{notesTask.name}</span>
					{/if}
					<button type="button" class="notes-close" onclick={closeNotes} aria-label="Close notes"
						>×</button
					>
				</div>
				<textarea
					class="notes-input"
					bind:value={notesDraft}
					rows="4"
					placeholder="Capture context, links, or reminders…"
					onfocus={() => (notesFocused = true)}
					onblur={() => {
						notesFocused = false;
						void persistNotes();
					}}
					onkeydown={onNotesKeydown}
				></textarea>
				<p class="notes-hint">Saves when you leave the field · ⌘/Ctrl+Enter</p>
			</div>
		{/if}

		<div class="card summary">
			<p class="lbl">The day</p>
			{#if daySummary.empty}
				<p class="summary-total muted">0m</p>
				<p class="summary-range">{daySummary.rangeLabel}</p>
			{:else}
				<p class="summary-total">{daySummary.plannedLabel}</p>
				<p class="summary-range">{daySummary.rangeLabel}</p>
			{/if}
			<p class="summary-open">{daySummary.openNote}</p>
		</div>
	</aside>

	<section class="card day" aria-label="Day timeline">
		<div class="day-scroll" bind:this={dayScrollEl}>
		<div
			class="day-grid"
			class:aura={dropAura || selectedTaskId != null || breakPickId != null}
			class:pick={selectedTaskId != null || breakPickId != null}
			style={`height: ${gridHeight}px`}
			onclick={onGridClick}
			role="presentation"
		>
			{#each hours as h}
				<div class="hour-line" style={`top: ${topFor(h)}px`}>
					<span>{clockLabel(h)}</span>
				</div>
			{/each}

			{#each openGaps as gap (gap.key)}
				<div
					class="block open"
					style={`top: ${blockTop(gap.startMin)}px; height: ${blockHeight(gap.startMin, gap.endMin)}px`}
					aria-hidden="true"
				>
					<span>Open · {fmt(gap.startMin)} – {fmt(gap.endMin)}</span>
				</div>
			{/each}

			{#each slots as slot (slot.id)}
				{@const start =
					draggingId === slot.id && previewStart != null ? previewStart : slot.startMin}
				{@const end = start + (slot.endMin - slot.startMin)}
				{@const warn = overlapsOthers({ id: slot.id, startMin: start, endMin: end })}
				{@const picking = breakPickId === slot.id}
				{@const live = activeTaskId === slot.taskId}
				{@const tint = colorForTask(slot.taskId)}
				<div
					class="block"
					class:ghost={draggingId === slot.id}
					class:warn
					class:picking
					class:live
					style={`top: ${blockTop(start)}px; height: ${blockHeight(start, end)}px; --tint: ${tint}`}
					onpointerdown={(e) => {
						e.stopPropagation();
						onBlockPointerDown(e, slot);
					}}
					onpointermove={(e) => onBlockPointerMove(e, slot)}
					onpointerleave={() => {
						if (breakPickId === slot.id) breakCursor = null;
					}}
					role="group"
					aria-label="{slot.name} {fmt(start)} to {fmt(end)}"
				>
					<span class="accent" aria-hidden="true"></span>
					{#if picking && breakCursor}
						<div
							class="break-line"
							class:invalid={!breakCursor.valid}
							style={`top: ${topFor(breakCursor.min) - blockTop(start)}px`}
						></div>
					{/if}
					<div class="block-copy">
						<h3 class="block-name">{slot.name}</h3>
						<p class="block-time">
							{fmt(start)} – {fmt(end)}
							{#if live}
								<span class="live-tag"> · in progress</span>
							{/if}
							{#if slot.deadline}
								<em class="block-due">{formatDeadlineRemaining(slot.deadline)}</em>
							{/if}
						</p>
					</div>
					<div class="block-actions">
						<button
							type="button"
							class="ic play"
							title="Start focus"
							aria-label="Start {slot.name}"
							onpointerdown={(e) => e.stopPropagation()}
							onclick={(e) => {
								e.stopPropagation();
								void onStart(slot.taskId);
							}}
						>
							<IconPlay size={14} />
						</button>
						<button
							type="button"
							class="ic notes"
							class:filled={Boolean(slot.notes.trim())}
							class:active={notesTaskId === slot.taskId}
							title="Notes"
							aria-label="Notes for {slot.name}"
							aria-pressed={notesTaskId === slot.taskId}
							onpointerdown={(e) => e.stopPropagation()}
							onclick={(e) => {
								e.stopPropagation();
								if (notesTaskId === slot.taskId) closeNotes();
								else openNotes(slot.taskId);
							}}
						>
							<svg
								width="14"
								height="14"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								stroke-linejoin="round"
								aria-hidden="true"
							>
								<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
								<path d="M14 3v6h6" />
								<path d="M8 13h8M8 17h5" />
							</svg>
						</button>
						{#if canSplit(slot)}
							<button
								type="button"
								class="ic"
								class:active={picking}
								title="Choose where break starts — remaining work continues after 15m"
								aria-label="Set break point on {slot.name}"
								aria-pressed={picking}
								onpointerdown={(e) => e.stopPropagation()}
								onclick={(e) => {
									e.stopPropagation();
									if (picking) cancelBreakPick();
									else startBreakPick(slot);
								}}
							>
								<IconBreak size={14} />
							</button>
						{/if}
						<button
							type="button"
							class="ic del"
							title="Remove from schedule"
							aria-label="Remove {slot.name} from schedule"
							onpointerdown={(e) => e.stopPropagation()}
							onclick={(e) => {
								e.stopPropagation();
								if (breakPickId === slot.id) cancelBreakPick();
								void onRemove(slot.id!);
							}}
						>
							<IconTrash size={14} />
						</button>
					</div>
				</div>
			{/each}

			{#if showNow}
				<div class="now-line" style={`top: ${topFor(nowMin)}px`} aria-hidden="true"></div>
				<div class="now-tag" style={`top: ${topFor(nowMin)}px`}>
					{fmt(Math.floor(nowMin))}
				</div>
			{/if}
		</div>
		</div>
	</section>
</div>

{#if placing}
	<div
		class="drag-ghost"
		style={`left: ${placing.x + 12}px; top: ${placing.y + 12}px; --tint: ${colorForTask(placing.taskId)}`}
		aria-hidden="true"
	>
		{placing.name}
		<small>{placing.durationMin}m</small>
	</div>
{/if}

{#if breakCursor}
	<div
		class="time-cursor"
		class:invalid={!breakCursor.valid}
		style={`left: ${breakCursor.x + 14}px; top: ${breakCursor.y - 14}px`}
		aria-live="polite"
	>
		{fmt(breakCursor.min)}
		<small>break · then continue</small>
	</div>
{/if}

<style>
	.schedule {
		display: grid;
		grid-template-columns: minmax(14rem, 16.25rem) minmax(0, 1fr);
		gap: 1.5rem;
		align-items: start;
	}

	.side {
		display: flex;
		flex-direction: column;
		gap: 1.15rem;
		position: sticky;
		top: 1rem;
	}

	.card {
		background: var(--surface);
		border-radius: 2rem;
		box-shadow: var(--shadow-paper);
	}

	.pool {
		padding: 1.4rem 1.3rem;
	}

	.pool h2 {
		margin: 0 0 0.55rem;
		font-family: var(--font-display);
		font-size: 1.35rem;
		font-weight: 400;
	}

	.hint {
		margin: 0 0 1rem;
		font-size: 0.88rem;
		line-height: 1.55;
		color: var(--text-muted);
	}

	.lbl {
		margin: 0;
		font-size: 0.75rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: var(--text-muted);
	}

	.summary {
		padding: 1.4rem 1.3rem;
	}

	.summary-total {
		margin: 0.7rem 0 0.2rem;
		font-family: var(--font-display);
		font-size: 2.1rem;
		line-height: 1.1;
		font-weight: 400;
	}

	.summary-total.muted {
		color: var(--text-muted);
	}

	.summary-range,
	.summary-open {
		margin: 0;
		font-size: 0.88rem;
		line-height: 1.5;
		color: var(--text-muted);
	}

	.summary-open {
		margin-top: 0.85rem;
	}

	.pool-list {
		display: flex;
		flex-direction: column;
		gap: 0.55rem;
		min-height: 1.5rem;
	}

	.pool-item {
		display: flex;
		align-items: center;
		gap: 0.55rem;
		padding: 0.7rem 0.65rem 0.7rem 0.7rem;
		border-radius: 1.1rem;
		background: color-mix(in srgb, var(--tint) 12%, var(--bg));
		font-size: 0.88rem;
		cursor: grab;
		touch-action: none;
		user-select: none;
		border: 1px solid transparent;
		animation: rise-in 0.45s var(--ease-water) both;
		animation-delay: calc(var(--i) * 40ms);
		transition:
			transform 0.35s var(--ease-water),
			box-shadow 0.35s var(--ease-water),
			border-color 0.35s var(--ease-water),
			background 0.35s var(--ease-water);
	}

	.pool-item:hover {
		transform: translateY(-2px);
		box-shadow: 0 8px 20px color-mix(in srgb, var(--clay) 10%, transparent);
	}

	.pool-item.selected {
		border-color: color-mix(in srgb, var(--matcha) 50%, transparent);
		background: color-mix(in srgb, var(--matcha) 14%, var(--surface));
	}

	.pool-item:active {
		cursor: grabbing;
		transform: scale(0.98);
	}

	.swatch {
		width: 0.45rem;
		height: 1.55rem;
		border-radius: 999px;
		background: var(--tint);
		flex-shrink: 0;
	}

	.pool-meta {
		display: flex;
		flex-direction: column;
		gap: 0.1rem;
		min-width: 0;
		flex: 1;
	}

	.pool-meta small,
	.empty {
		color: var(--text-muted);
	}

	.empty {
		margin: 0;
		font-size: 0.88rem;
	}

	.pool-actions {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: 0.3rem;
		flex-shrink: 0;
	}

	.place-btn,
	.notes-btn {
		flex-shrink: 0;
		border: none;
		border-radius: 999px;
		padding: 0.35rem 0.7rem;
		font-size: 0.75rem;
		font-family: var(--font-ui);
		cursor: pointer;
		color: var(--text);
		transition:
			transform 0.3s var(--ease-water),
			background 0.3s var(--ease-water),
			box-shadow 0.3s var(--ease-water);
	}

	.place-btn {
		background: color-mix(in srgb, var(--matcha) 28%, transparent);
	}

	.notes-btn {
		background: color-mix(in srgb, var(--indigo) 12%, transparent);
		color: var(--text-muted);
	}

	.notes-btn.filled,
	.notes-btn.active {
		background: color-mix(in srgb, var(--indigo) 22%, transparent);
		color: var(--text);
	}

	.notes-btn.active {
		box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--indigo) 40%, transparent);
	}

	.place-btn:hover,
	.notes-btn:hover {
		transform: scale(1.04);
	}

	.place-btn:hover {
		background: color-mix(in srgb, var(--matcha) 42%, transparent);
	}

	.notes-btn:hover {
		background: color-mix(in srgb, var(--indigo) 22%, transparent);
		color: var(--text);
	}

	.place-btn:active,
	.notes-btn:active {
		transform: scale(0.96);
	}

	.notes-card {
		padding: 1.25rem 1.2rem 1.1rem;
		animation: soft-in 0.35s var(--ease-water) both;
	}

	.notes-head {
		display: flex;
		align-items: baseline;
		gap: 0.55rem;
		margin-bottom: 0.7rem;
	}

	.notes-for,
	.notes-status {
		font-size: 0.8rem;
		color: var(--text-muted);
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		flex: 1;
	}

	.notes-status.saved {
		color: var(--matcha);
	}

	.notes-close {
		border: 0;
		background: transparent;
		color: var(--text-muted);
		font-size: 1.2rem;
		line-height: 1;
		cursor: pointer;
		padding: 0.15rem 0.35rem;
		border-radius: 0.45rem;
		margin-left: auto;
	}

	.notes-close:hover {
		background: color-mix(in srgb, var(--clay) 10%, transparent);
		color: var(--text);
	}

	.notes-input {
		width: 100%;
		resize: vertical;
		min-height: 5.5rem;
		border: 1px solid color-mix(in srgb, var(--clay) 14%, transparent);
		border-radius: 1rem;
		background: color-mix(in srgb, var(--bg) 70%, white);
		padding: 0.75rem 0.85rem;
		color: var(--text);
		font: inherit;
		font-size: 0.9rem;
		line-height: 1.45;
		outline: none;
		transition: border-color 0.35s var(--ease-water);
	}

	.notes-input:focus {
		border-color: color-mix(in srgb, var(--indigo) 45%, transparent);
	}

	.notes-input::placeholder {
		color: color-mix(in srgb, var(--text-muted) 80%, transparent);
	}

	.notes-hint {
		margin: 0.45rem 0 0;
		font-size: 0.72rem;
		color: var(--text-muted);
	}

	.day {
		padding: 1.15rem 1.15rem 1.25rem;
		overflow: hidden;
		display: flex;
		flex-direction: column;
		min-height: 0;
	}

	.day-scroll {
		max-height: min(68dvh, 42rem);
		overflow: auto;
		border-radius: 1.25rem;
		scroll-behavior: smooth;
		overscroll-behavior: contain;
		/* Soft fade so edges don’t feel cut off abruptly */
		mask-image: linear-gradient(
			to bottom,
			transparent 0,
			#000 12px,
			#000 calc(100% - 12px),
			transparent 100%
		);
	}

	.day-grid {
		position: relative;
		border-radius: 1.25rem;
		overflow: visible;
		transition: box-shadow 0.45s var(--ease-water);
	}

	.day-grid.aura {
		box-shadow:
			0 0 0 3px color-mix(in srgb, var(--matcha) 32%, transparent),
			0 0 32px color-mix(in srgb, var(--sakura) 18%, transparent);
	}

	.day-grid.pick {
		cursor: crosshair;
	}

	.hour-line {
		position: absolute;
		left: 0;
		right: 0;
		border-top: 1px solid color-mix(in srgb, var(--clay) 12%, transparent);
		pointer-events: none;
	}

	.hour-line span {
		position: absolute;
		left: 0;
		top: -0.55rem;
		width: 3.5rem;
		font-size: 0.75rem;
		color: var(--text-muted);
		background: var(--surface);
		padding-right: 0.35rem;
	}

	.block {
		position: absolute;
		left: 4.25rem;
		right: 0;
		box-sizing: border-box;
		border-radius: 1.25rem;
		padding: 0.45rem 0.55rem 0.45rem 1.15rem;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		overflow: visible;
		background: color-mix(in srgb, var(--tint) 22%, #fffdf9);
		border: 1px solid transparent;
		cursor: grab;
		touch-action: none;
		color: var(--text);
		animation: block-in 0.4s var(--ease-water) both;
		transition:
			transform 0.35s var(--ease-water),
			box-shadow 0.35s var(--ease-water),
			opacity 0.3s var(--ease-water),
			border-color 0.3s var(--ease-water),
			background 0.35s var(--ease-water);
	}

	.block:hover {
		transform: translateY(-1px);
		box-shadow: 0 10px 24px color-mix(in srgb, var(--clay) 12%, transparent);
		z-index: 2;
	}

	.block.ghost {
		opacity: 0.72;
		cursor: grabbing;
		transform: scale(1.01);
		z-index: 4;
		box-shadow: 0 14px 32px color-mix(in srgb, var(--clay) 16%, transparent);
	}

	.block.warn {
		border-color: color-mix(in srgb, #c45c5c 65%, transparent);
		background: color-mix(in srgb, #c45c5c 12%, var(--surface));
	}

	.block.picking {
		cursor: crosshair;
		border-color: color-mix(in srgb, var(--indigo) 55%, transparent);
		z-index: 3;
	}

	.block.live {
		box-shadow: 0 0 0 2px #8fa382;
		z-index: 2;
	}

	.block.open {
		border: 1px dashed #d9d3c7;
		background: transparent;
		align-items: center;
		justify-content: flex-start;
		color: var(--text-muted);
		font-size: 0.82rem;
		cursor: default;
		pointer-events: none;
		padding-left: 1rem;
		animation: soft-in 0.5s var(--ease-water) both;
	}

	.block.open:hover {
		transform: none;
		box-shadow: none;
	}

	.accent {
		position: absolute;
		left: 0;
		top: 0.55rem;
		bottom: 0.55rem;
		width: 5px;
		border-radius: 0 4px 4px 0;
		background: var(--tint);
	}

	.block-copy {
		min-width: 0;
		flex: 1;
	}

	.block-name {
		margin: 0;
		font-weight: 500;
		font-size: 0.95rem;
		font-family: var(--font-ui);
		line-height: 1.25;
	}

	.block-time {
		margin: 0.2rem 0 0;
		font-size: 0.82rem;
		color: var(--text-muted);
		line-height: 1.35;
	}

	.live-tag {
		color: var(--matcha);
		font-weight: 500;
	}

	.block-due,
	.due {
		font-style: normal;
		font-size: 0.75rem;
		color: #8c4a4c;
		margin-left: 0.55rem;
		font-weight: 500;
	}

	.break-line {
		position: absolute;
		left: 0;
		right: 0;
		height: 0;
		border-top: 2px dashed color-mix(in srgb, var(--indigo) 70%, transparent);
		pointer-events: none;
		z-index: 1;
	}

	.break-line.invalid {
		border-top-color: color-mix(in srgb, #c45c5c 70%, transparent);
	}

	.block-actions {
		display: flex;
		align-items: center;
		gap: 0.2rem;
		flex-shrink: 0;
		opacity: 1;
		z-index: 2;
	}

	.ic {
		width: 2rem;
		height: 2rem;
		border-radius: 50%;
		border: 1px solid color-mix(in srgb, var(--clay) 16%, transparent);
		background: #fffdf9;
		box-shadow: 0 1px 2px color-mix(in srgb, var(--clay) 10%, transparent);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		color: #3b3631;
		touch-action: manipulation;
		transition:
			transform 0.3s var(--ease-water),
			background 0.3s var(--ease-water),
			color 0.3s var(--ease-water),
			border-color 0.3s var(--ease-water);
	}

	.ic:hover {
		transform: scale(1.08);
		background: #fff;
		border-color: color-mix(in srgb, var(--clay) 28%, transparent);
	}

	.ic:active {
		transform: scale(0.94);
	}

	.ic.play:hover {
		background: color-mix(in srgb, var(--matcha) 28%, #fffdf9);
		border-color: color-mix(in srgb, var(--matcha) 40%, transparent);
		color: color-mix(in srgb, var(--matcha) 80%, #2a3a28);
	}

	.ic.notes.filled::after {
		content: '';
		position: absolute;
		top: 0.2rem;
		right: 0.2rem;
		width: 0.35rem;
		height: 0.35rem;
		border-radius: 50%;
		background: var(--indigo);
		box-shadow: 0 0 0 1.5px #fffdf9;
	}

	.ic.notes {
		position: relative;
	}

	.ic.notes.active,
	.ic.active {
		background: color-mix(in srgb, var(--indigo) 18%, #fffdf9);
		border-color: color-mix(in srgb, var(--indigo) 40%, transparent);
	}

	.ic.del {
		color: #8c4a4c;
	}

	.ic.del:hover {
		background: color-mix(in srgb, var(--sakura) 35%, #fffdf9);
		border-color: color-mix(in srgb, var(--sakura) 50%, transparent);
	}

	.now-line {
		position: absolute;
		left: 3.7rem;
		right: 0;
		height: 2px;
		background: #b9696b;
		border-radius: 2px;
		pointer-events: none;
		z-index: 5;
		transform: translateY(-1px);
		animation: now-pulse 2.8s ease-in-out infinite;
	}

	.now-tag {
		position: absolute;
		left: 0;
		width: 3.5rem;
		transform: translateY(-50%);
		font-size: 0.75rem;
		font-weight: 500;
		color: #8c4a4c;
		background: var(--surface);
		border-radius: 0.5rem;
		text-align: center;
		line-height: 1.15rem;
		pointer-events: none;
		z-index: 5;
	}

	.drag-ghost,
	.time-cursor {
		position: fixed;
		z-index: 40;
		pointer-events: none;
		display: flex;
		flex-direction: column;
		gap: 0.1rem;
		padding: 0.55rem 0.8rem;
		border-radius: 1rem;
		background: color-mix(in srgb, var(--tint, var(--matcha)) 26%, var(--surface));
		box-shadow: var(--shadow-paper);
		font-size: 0.88rem;
		white-space: nowrap;
		animation: soft-in 0.2s var(--ease-water) both;
	}

	.time-cursor {
		background: var(--surface);
		border: 1px solid color-mix(in srgb, var(--indigo) 35%, transparent);
		font-variant-numeric: tabular-nums;
		font-weight: 600;
	}

	.time-cursor.invalid {
		border-color: color-mix(in srgb, #c45c5c 55%, transparent);
		color: #8a4545;
	}

	.drag-ghost small,
	.time-cursor small {
		color: var(--text-muted);
		font-size: 0.7rem;
		font-weight: 400;
	}

	@keyframes rise-in {
		from {
			opacity: 0;
			transform: translateY(8px);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	@keyframes block-in {
		from {
			opacity: 0;
			transform: translateY(6px) scale(0.98);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	@keyframes soft-in {
		from {
			opacity: 0;
		}
		to {
			opacity: 1;
		}
	}

	@keyframes now-pulse {
		0%,
		100% {
			opacity: 0.75;
		}
		50% {
			opacity: 1;
		}
	}

	@media (max-width: 820px) {
		.schedule {
			grid-template-columns: 1fr;
		}

		.side {
			position: static;
		}
	}

	@media (max-width: 520px) {
		.day {
			padding: 1rem;
		}

		.block {
			left: 3.4rem;
			padding-right: 0.4rem;
			gap: 0.35rem;
		}

		.ic {
			width: 1.85rem;
			height: 1.85rem;
		}

		.now-line {
			left: 3.1rem;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.pool-item,
		.block,
		.block.open,
		.drag-ghost,
		.time-cursor,
		.now-line {
			animation: none;
		}

		.pool-item,
		.block,
		.ic,
		.place-btn,
		.day-grid {
			transition: none;
		}

		.pool-item:hover,
		.block:hover,
		.ic:hover,
		.place-btn:hover {
			transform: none;
		}
	}
</style>
