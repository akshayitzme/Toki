<script lang="ts">
	import { fly } from 'svelte/transition';
	import { dismissUndo, performUndo, undoStore } from '../stores/undo.svelte';
</script>

{#if undoStore.current}
	<div class="toast" transition:fly={{ y: 24, duration: 420 }} role="status">
		<span>{undoStore.current.message}</span>
		<button type="button" class="undo-btn" onclick={() => performUndo()}>Undo</button>
		<button type="button" class="dismiss" aria-label="Dismiss" onclick={() => dismissUndo()}
			>×</button
		>
	</div>
{/if}

<style>
	.toast {
		position: fixed;
		bottom: 1.5rem;
		left: 50%;
		transform: translateX(-50%);
		display: flex;
		align-items: center;
		gap: 0.85rem;
		padding: 0.85rem 1.1rem;
		background: var(--surface);
		color: var(--text);
		border-radius: 1.25rem;
		box-shadow: var(--shadow-paper);
		z-index: 50;
		min-width: min(22rem, calc(100vw - 2rem));
		font-family: var(--font-ui);
		font-size: 0.92rem;
	}

	.undo-btn {
		margin-left: auto;
		background: transparent;
		border: none;
		color: var(--indigo);
		font-weight: 600;
		cursor: pointer;
		font-family: inherit;
		padding: 0.25rem 0.4rem;
	}

	.dismiss {
		border: none;
		background: transparent;
		color: var(--text-muted);
		cursor: pointer;
		font-size: 1.1rem;
		line-height: 1;
		padding: 0.15rem;
	}
</style>
