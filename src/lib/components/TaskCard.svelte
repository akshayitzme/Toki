<script lang="ts">
	import { formatDuration } from '../format';
	import { colorForTask } from '../task-colors';
	import type { Task } from '../db';

	let {
		task,
		index = 0,
		onComplete,
		onDelete,
		onFocus,
		onSchedule,
		onNotesChange,
		completing = false
	}: {
		task: Task;
		index?: number;
		onComplete?: () => void;
		onDelete?: () => void;
		onFocus?: () => void;
		onSchedule?: () => void;
		onNotesChange?: (notes: string) => void | Promise<void>;
		completing?: boolean;
	} = $props();

	const doneMs = $derived(task.totalRequiredMs - task.remainingMs);
	const pct = $derived(
		task.totalRequiredMs > 0
			? Math.min(100, Math.round((doneMs / task.totalRequiredMs) * 100))
			: 0
	);
	const color = $derived(colorForTask(task.id ?? 0));
	const hasNotes = $derived(Boolean((task.notes ?? '').trim()));
	const deadlineLabel = $derived.by(() => {
		if (!task.deadline) return null;
		const d = new Date(task.deadline + 'T12:00:00');
		return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
	});

	let draft = $state('');
	let saving = $state(false);
	let savedFlash = $state(false);
	let focused = $state(false);
	let notesOpen = $state(false);

	$effect(() => {
		if (!focused) draft = task.notes ?? '';
	});

	async function persistNotes() {
		if (!onNotesChange) return;
		const next = draft;
		const prev = task.notes ?? '';
		if (next === prev) return;
		saving = true;
		savedFlash = false;
		try {
			await onNotesChange(next);
			savedFlash = true;
			window.setTimeout(() => {
				savedFlash = false;
			}, 1200);
		} finally {
			saving = false;
		}
	}

	function onNotesKeydown(e: KeyboardEvent) {
		if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
			e.preventDefault();
			(e.currentTarget as HTMLTextAreaElement).blur();
		}
	}
</script>

<article class="task" class:completing style={`--delay: ${0.15 + index * 0.1}s`}>
	<div class="info">
		<div class="title-row">
			<span class="dot" style={`background: ${color}`}></span>
			<h3>{task.name}</h3>
			{#if onNotesChange || hasNotes}
				<button
					type="button"
					class="nt"
					class:filled={hasNotes}
					class:open={notesOpen}
					title={hasNotes ? 'Edit notes' : 'Add notes'}
					aria-label={hasNotes ? 'Has notes — edit' : 'Add notes'}
					aria-expanded={notesOpen}
					onclick={() => (notesOpen = !notesOpen)}
				></button>
			{/if}
			<span class="tag">{task.type === 'daily' ? 'Daily' : 'One-time'}</span>
		</div>
		<p class="meta">
			{formatDuration(doneMs)} of {formatDuration(task.totalRequiredMs)}
			{#if deadlineLabel}
				· due {deadlineLabel}
			{/if}
		</p>
	</div>

	<div class="track" role="img" aria-label={`${pct} percent done`}>
		<div
			class="fill"
			style={`width: ${pct}%; background: ${color}; animation-delay: var(--delay)`}
		></div>
	</div>

	<div class="acts">
		{#if onFocus}
			<button type="button" class="b main" onclick={onFocus}>Focus</button>
		{/if}
		{#if onSchedule}
			<button type="button" class="b" onclick={onSchedule}>Schedule</button>
		{/if}
		{#if onComplete}
			<button
				type="button"
				class="chk"
				aria-label="Complete {task.name}"
				onclick={onComplete}
			>
				<svg
					width="18"
					height="18"
					viewBox="0 0 16 16"
					fill="none"
					stroke="currentColor"
					stroke-width="1.8"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<path d="M3.5 8.5l3 3 6-7" />
				</svg>
			</button>
		{/if}
		{#if onDelete}
			<button type="button" class="del" aria-label="Delete {task.name}" onclick={onDelete}>
				<svg
					width="16"
					height="16"
					viewBox="0 0 16 16"
					fill="none"
					stroke="currentColor"
					stroke-width="1.5"
					stroke-linecap="round"
					aria-hidden="true"
				>
					<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.5 8.5h6l.5-8.5" />
				</svg>
			</button>
		{/if}
	</div>

	{#if notesOpen}
		<div class="notes-panel">
			{#if onNotesChange}
				<label class="notes-field">
					{#if saving || savedFlash}
						<span class="notes-label">
							{#if saving}
								<span class="notes-status">Saving…</span>
							{:else}
								<span class="notes-status saved">Saved</span>
							{/if}
						</span>
					{/if}
					<textarea
						class="notes"
						bind:value={draft}
						rows="3"
						placeholder="Add a note…"
						onfocus={() => (focused = true)}
						onblur={() => {
							focused = false;
							void persistNotes();
						}}
						onkeydown={onNotesKeydown}
					></textarea>
				</label>
			{:else if hasNotes}
				<p class="notes-read">{task.notes}</p>
			{/if}
		</div>
	{/if}
</article>

<style>
	.task {
		display: grid;
		grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr) auto;
		gap: 1.5rem;
		align-items: center;
		padding: 1.25rem 1.5rem;
		background: var(--surface);
		border-radius: 1.75rem;
		box-shadow: var(--shadow-paper);
		transition:
			transform 0.7s var(--ease-water),
			box-shadow 0.7s ease,
			opacity 0.5s var(--ease-water);
	}

	.task:hover,
	.task:focus-within {
		transform: translateY(-3px);
		box-shadow:
			0 1px 2px color-mix(in srgb, var(--clay) 6%, transparent),
			0 18px 44px color-mix(in srgb, var(--clay) 12%, transparent);
	}

	.task.completing {
		opacity: 0;
		transform: scale(0.96) translateY(-4px);
		pointer-events: none;
	}

	.info {
		min-width: 0;
	}

	.title-row {
		display: flex;
		align-items: center;
		gap: 0.7rem;
		min-width: 0;
	}

	h3 {
		margin: 0;
		font-family: var(--font-display);
		font-weight: 400;
		font-size: 1.2rem;
		color: var(--text);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.dot {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		flex: none;
		transition: transform 0.7s var(--ease-water);
	}

	.task:hover .dot {
		transform: scale(1.5);
	}

	.tag {
		font-size: 0.68rem;
		letter-spacing: 0.12em;
		text-transform: uppercase;
		color: var(--text-muted);
		flex-shrink: 0;
	}

	.nt {
		width: 6px;
		height: 6px;
		border-radius: 50%;
		border: 0;
		padding: 0;
		background: color-mix(in srgb, var(--sakura) 55%, transparent);
		cursor: pointer;
		flex-shrink: 0;
		transition:
			transform 0.45s var(--ease-water),
			background 0.45s ease,
			box-shadow 0.45s ease;
	}

	.nt.filled {
		background: #d4a0a0;
	}

	.nt.open,
	.nt:hover {
		transform: scale(1.6);
		box-shadow: 0 0 0 4px color-mix(in srgb, var(--sakura) 28%, transparent);
	}

	.meta {
		margin: 0.4rem 0 0 1.35rem;
		font-size: 0.82rem;
		color: var(--text-muted);
	}

	.track {
		height: 6px;
		border-radius: 6px;
		background: color-mix(in srgb, var(--clay) 10%, transparent);
		overflow: hidden;
	}

	.fill {
		height: 100%;
		border-radius: 6px;
		transform-origin: left;
		animation: grow 1.6s var(--ease-water) both;
	}

	@keyframes grow {
		from {
			transform: scaleX(0);
		}
		to {
			transform: scaleX(1);
		}
	}

	.acts {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		opacity: 0.72;
		transition: opacity 0.6s ease;
	}

	.task:hover .acts,
	.task:focus-within .acts {
		opacity: 1;
	}

	.b {
		min-height: 2.75rem;
		padding: 0 1.1rem;
		border: 0;
		border-radius: 999px;
		background: color-mix(in srgb, var(--clay) 8%, transparent);
		color: var(--text);
		font-family: var(--font-ui);
		font-size: 0.88rem;
		font-weight: 500;
		cursor: pointer;
		transition:
			background 0.5s ease,
			transform 0.5s var(--ease-water);
	}

	.b:hover {
		background: color-mix(in srgb, var(--clay) 14%, transparent);
	}

	.b.main {
		background: color-mix(in srgb, var(--matcha) 32%, transparent);
	}

	.b.main:hover {
		background: color-mix(in srgb, var(--matcha) 44%, transparent);
	}

	.b:active,
	.chk:active,
	.del:active {
		transform: scale(0.94);
	}

	.chk,
	.del {
		width: 2.75rem;
		height: 2.75rem;
		border: 0;
		border-radius: 50%;
		background: transparent;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		color: var(--text-muted);
		transition:
			background 0.5s ease,
			color 0.5s ease,
			transform 0.5s var(--ease-water),
			box-shadow 0.5s ease;
	}

	.chk :global(svg path) {
		stroke-dasharray: 14;
		stroke-dashoffset: 14;
		transition: stroke-dashoffset 0.7s var(--ease-water);
	}

	.chk {
		box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--clay) 22%, transparent);
	}

	.chk:hover {
		background: color-mix(in srgb, var(--matcha) 32%, transparent);
		color: var(--text);
		box-shadow: none;
	}

	.chk:hover :global(svg path) {
		stroke-dashoffset: 0;
	}

	.del:hover {
		background: color-mix(in srgb, var(--sakura) 28%, transparent);
		color: #8c4a4c;
	}

	.notes-panel {
		grid-column: 1 / -1;
		margin-top: -0.35rem;
	}

	.notes-field {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}

	.notes-label {
		font-family: var(--font-ui);
		font-size: 0.72rem;
		text-align: right;
	}

	.notes-status {
		color: var(--text-muted);
	}

	.notes-status.saved {
		color: var(--matcha);
	}

	.notes {
		width: 100%;
		resize: vertical;
		min-height: 2.6rem;
		max-height: 10rem;
		border: 1px solid color-mix(in srgb, var(--clay) 14%, transparent);
		background: color-mix(in srgb, var(--bg) 70%, white);
		border-radius: 0.95rem;
		padding: 0.55rem 0.75rem;
		font-family: var(--font-ui);
		font-size: 0.88rem;
		line-height: 1.4;
		color: var(--text);
		outline: none;
		transition: border-color 0.35s var(--ease-water);
	}

	.notes:focus {
		border-color: color-mix(in srgb, var(--indigo) 45%, transparent);
	}

	.notes-read {
		margin: 0;
		font-family: var(--font-ui);
		font-size: 0.88rem;
		line-height: 1.4;
		color: var(--text-muted);
		white-space: pre-wrap;
	}

	@media (max-width: 860px) {
		.task {
			grid-template-columns: 1fr;
			gap: 1rem;
		}

		.acts {
			opacity: 1;
			flex-wrap: wrap;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.task,
		.dot,
		.fill,
		.acts,
		.b,
		.chk,
		.del,
		.nt {
			animation: none !important;
			transition: none !important;
		}
	}
</style>
