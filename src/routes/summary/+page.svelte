<script lang="ts">
	import { onMount } from 'svelte';
	import DaySummaryCard from '#lib/components/DaySummaryCard.svelte';
	import { getDaySummary, type DaySummary } from '#lib/db';
	import { captureElementPng } from '#lib/export-summary-image';
	import { addDays, toDateKey } from '#lib/format';

	let date = $state(toDateKey());
	let summary = $state<DaySummary | null>(null);
	let cardEl = $state<HTMLElement | null>(null);
	let exporting = $state(false);
	let status = $state('');

	async function refresh() {
		summary = await getDaySummary(date);
		status = '';
	}

	onMount(() => {
		void refresh();
	});

	$effect(() => {
		date;
		void refresh();
	});

	async function makeBlob() {
		if (!summary || !cardEl) throw new Error('Nothing to export');
		return captureElementPng(cardEl);
	}

	async function downloadImage() {
		if (!summary) return;
		exporting = true;
		status = '';
		try {
			const blob = await makeBlob();
			const url = URL.createObjectURL(blob);
			const a = document.createElement('a');
			a.href = url;
			a.download = `toki-day-${summary.dateKey}.png`;
			a.click();
			URL.revokeObjectURL(url);
			status = 'Saved as PNG.';
		} catch (err) {
			status = err instanceof Error ? err.message : 'Could not export image.';
		} finally {
			exporting = false;
		}
	}

	async function copyImage() {
		if (!summary) return;
		exporting = true;
		status = '';
		try {
			const blob = await makeBlob();
			if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
				throw new Error('Clipboard images aren’t supported here — try Download.');
			}
			await navigator.clipboard.write([
				new ClipboardItem({
					// Some browsers require a Promise-valued blob
					'image/png': Promise.resolve(blob)
				})
			]);
			status = 'Copied to clipboard.';
		} catch (err) {
			status = err instanceof Error ? err.message : 'Could not copy image.';
		} finally {
			exporting = false;
		}
	}

	async function shareImage() {
		if (!summary) return;
		exporting = true;
		status = '';
		try {
			const blob = await makeBlob();
			const file = new File([blob], `toki-day-${summary.dateKey}.png`, {
				type: 'image/png'
			});
			if (navigator.share && navigator.canShare?.({ files: [file] })) {
				await navigator.share({
					files: [file],
					title: 'Toki day summary',
					text: `My focus on ${summary.dateKey}`
				});
				status = 'Shared.';
			} else {
				await downloadImage();
			}
		} catch (err) {
			if (err instanceof Error && err.name === 'AbortError') status = '';
			else status = err instanceof Error ? err.message : 'Share failed.';
		} finally {
			exporting = false;
		}
	}

	const canExport = $derived(!exporting && !!summary && summary.totalMs > 0 && !!cardEl);
</script>

<section>
	<h1 class="page-title">Summary</h1>
	<p class="page-sub">A calm record of where your time went — made to share.</p>

	<div class="toolbar">
		<button type="button" class="btn ghost" onclick={() => (date = addDays(date, -1))}
			>← Day</button
		>
		<input class="date-input" type="date" bind:value={date} />
		<button type="button" class="btn ghost" onclick={() => (date = addDays(date, 1))}
			>Day →</button
		>
		<button type="button" class="btn" onclick={() => (date = toDateKey())}>Today</button>
	</div>

	{#if summary}
		<div class="stage">
			<DaySummaryCard {summary} bind:element={cardEl} />
		</div>

		<div class="btn-row actions">
			<button type="button" class="btn matcha" disabled={!canExport} onclick={downloadImage}>
				{exporting ? 'Preparing…' : 'Download picture'}
			</button>
			<button type="button" class="btn" disabled={!canExport} onclick={copyImage}>
				Copy image
			</button>
			<button type="button" class="btn" disabled={!canExport} onclick={shareImage}>
				Share
			</button>
		</div>
		{#if status}
			<p class="status">{status}</p>
		{/if}
	{/if}
</section>

<style>
	.toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.45rem;
		margin-bottom: 1.5rem;
	}

	.date-input {
		border: 1px solid color-mix(in srgb, var(--clay) 16%, transparent);
		background: var(--surface);
		border-radius: 999px;
		padding: 0.5rem 0.85rem;
		color: var(--text);
		font-family: var(--font-ui);
	}

	.stage {
		display: flex;
		justify-content: center;
		padding: 0.5rem 0 1.25rem;
		overflow-x: auto;
	}

	.actions {
		justify-content: center;
		flex-wrap: wrap;
	}

	.status {
		text-align: center;
		color: var(--matcha);
		font-size: 0.9rem;
		margin-top: 0.75rem;
	}
</style>
