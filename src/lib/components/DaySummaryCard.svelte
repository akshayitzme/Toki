<script lang="ts">
	import { formatDuration, formatMinOfDay } from '../format';
	import type { DaySummary } from '../db';
	import { prefs } from '../stores/preferences.svelte';

	let {
		summary,
		element = $bindable(null)
	}: {
		summary: DaySummary;
		element?: HTMLElement | null;
	} = $props();

	const hour12 = $derived(prefs.hourFormat === '12');
	const displayName = $derived(prefs.displayName.trim());

	function clock(ts: number) {
		const d = new Date(ts);
		const min = d.getHours() * 60 + d.getMinutes();
		return formatMinOfDay(min, hour12);
	}

	function prettyDate(dateKey: string) {
		const d = new Date(dateKey + 'T12:00:00');
		return d.toLocaleDateString(undefined, {
			weekday: 'long',
			month: 'long',
			day: 'numeric',
			year: 'numeric'
		});
	}

	const maxTaskMs = $derived(Math.max(1, ...summary.tasks.map((t) => t.durationMs)));
</script>

<article class="card" bind:this={element}>
	<header class="head">
		<img src="/logo-mark.png" alt="" class="mark" />
		<div class="head-text">
			<p class="brand">TOKI</p>
			<p class="date">{prettyDate(summary.dateKey)}</p>
			{#if displayName}
				<p class="who">{displayName}</p>
			{/if}
		</div>
		<div class="hero">
			<p class="eyebrow">Day summary</p>
			<p class="total">{formatDuration(summary.totalMs)}</p>
			<p class="meta">
				{summary.tasks.length} task{summary.tasks.length === 1 ? '' : 's'}
				· {summary.segmentCount} segment{summary.segmentCount === 1 ? '' : 's'}
			</p>
		</div>
	</header>

	{#if summary.tasks.length}
		<div class="body">
			<section class="rollups">
				<p class="section-label">Tasks</p>
				{#each summary.tasks as task (task.taskId)}
					<div class="row">
						<div class="row-top">
							<span class="name">{task.name}</span>
							<span class="dur">{formatDuration(task.durationMs)}</span>
						</div>
						<div class="track" aria-hidden="true">
							<div
								class="fill"
								style={`width: ${(task.durationMs / maxTaskMs) * 100}%`}
							></div>
						</div>
						{#if task.notes}
							<p class="notes">{task.notes}</p>
						{/if}
					</div>
				{/each}
			</section>

			<section class="timeline">
				<p class="section-label">Timeline</p>
				<ul>
					{#each summary.segments as seg, i (seg.startTime + '-' + i)}
						<li>
							<span class="when"
								>{clock(seg.startTime)} – {clock(seg.endTime)}</span
							>
							<span class="what">{seg.name}</span>
							<span class="len">{formatDuration(seg.durationMs)}</span>
						</li>
					{/each}
				</ul>
			</section>
		</div>
	{:else}
		<p class="empty">No focused time recorded this day.</p>
	{/if}

	<footer class="foot">
		<span>Focused time for this day</span>
		<img src="/logo-lockup.png" alt="Toki" class="lockup" />
	</footer>
</article>

<style>
	.card {
		width: min(720px, 100%);
		background:
			radial-gradient(ellipse 80% 40% at 0% 0%, rgba(125, 155, 118, 0.14), transparent),
			radial-gradient(ellipse 60% 35% at 100% 10%, rgba(212, 165, 165, 0.12), transparent),
			#f9f7f2;
		color: #3a342c;
		border-radius: 1.35rem;
		padding: 1.45rem 1.35rem 1.1rem;
		overflow: visible;
		box-shadow:
			0 1px 2px rgba(107, 94, 82, 0.06),
			0 18px 40px rgba(107, 94, 82, 0.1);
		font-family: 'Figtree', system-ui, sans-serif;
	}

	.head {
		display: flex;
		align-items: center;
		gap: 0.85rem 1rem;
		flex-wrap: wrap;
		margin-bottom: 1rem;
		padding-bottom: 0.85rem;
		border-bottom: 1px solid rgba(107, 94, 82, 0.1);
	}

	.mark {
		width: 2.5rem;
		height: 2.5rem;
		object-fit: contain;
		object-position: center;
		flex-shrink: 0;
	}

	.head-text {
		min-width: 0;
		flex: 1 1 10rem;
	}

	.brand {
		margin: 0;
		font-size: 0.68rem;
		letter-spacing: 0.22em;
		font-weight: 600;
		color: #6b5e52;
	}

	.date {
		margin: 0.1rem 0 0;
		font-family: 'Noto Serif', Georgia, serif;
		font-size: 0.88rem;
		color: #3a342c;
	}

	.who {
		margin: 0.2rem 0 0;
		font-size: 0.78rem;
		color: #7a7268;
	}

	.hero {
		margin-left: auto;
		text-align: right;
		flex: 0 1 auto;
	}

	.eyebrow {
		margin: 0;
		font-size: 0.65rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: #7a7268;
	}

	.total {
		margin: 0.1rem 0 0.05rem;
		font-family: 'Noto Serif', Georgia, serif;
		font-size: 1.85rem;
		font-weight: 500;
		letter-spacing: 0.02em;
		line-height: 1.05;
	}

	.meta {
		margin: 0;
		font-size: 0.78rem;
		color: #7a7268;
	}

	.body {
		display: grid;
		grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
		gap: 1rem 1.25rem;
		align-items: start;
	}

	.section-label {
		margin: 0 0 0.5rem;
		font-size: 0.65rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: #7a7268;
	}

	.rollups {
		display: flex;
		flex-direction: column;
		gap: 0.55rem;
	}

	.row-top {
		display: flex;
		justify-content: space-between;
		gap: 0.6rem;
		margin-bottom: 0.25rem;
	}

	.name {
		font-weight: 600;
		font-size: 0.86rem;
	}

	.dur {
		font-variant-numeric: tabular-nums;
		font-size: 0.8rem;
		color: #6b5e52;
	}

	.track {
		height: 0.32rem;
		border-radius: 999px;
		background: rgba(107, 94, 82, 0.1);
		overflow: hidden;
	}

	.fill {
		height: 100%;
		border-radius: inherit;
		background: linear-gradient(90deg, #7d9b76, #9bb396);
	}

	.notes {
		margin: 0.3rem 0 0;
		font-size: 0.74rem;
		line-height: 1.35;
		color: #7a7268;
		white-space: pre-wrap;
	}

	.timeline ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
	}

	.timeline li {
		display: grid;
		grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr) auto;
		gap: 0.35rem 0.45rem;
		align-items: baseline;
		padding: 0.38rem 0.55rem;
		border-radius: 0.65rem;
		background: rgba(255, 252, 247, 0.72);
		font-size: 0.74rem;
	}

	.when {
		color: #7a7268;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.what {
		font-weight: 500;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.len {
		color: #6b5e52;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.empty {
		margin: 0.35rem 0 0.75rem;
		color: #7a7268;
		font-size: 0.9rem;
	}

	.foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		margin-top: 0.9rem;
		padding-top: 0.7rem;
		border-top: 1px solid rgba(107, 94, 82, 0.12);
		font-size: 0.7rem;
		color: #7a7268;
		letter-spacing: 0.04em;
	}

	.lockup {
		height: 1.15rem;
		width: auto;
	}

	@media (max-width: 640px) {
		.head {
			align-items: flex-start;
		}

		.hero {
			margin-left: 0;
			text-align: left;
			width: 100%;
			padding-left: calc(2.5rem + 0.85rem);
		}

		.body {
			grid-template-columns: 1fr;
			gap: 0.9rem;
		}

		.timeline li {
			grid-template-columns: 1fr auto;
		}

		.when {
			grid-column: 1 / -1;
		}
	}
</style>
