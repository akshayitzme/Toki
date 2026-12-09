<script lang="ts">
	import { formatHMS } from '../timer';

	let {
		elapsedMs = 0,
		running = false,
		label = 'No active task'
	}: {
		elapsedMs?: number;
		running?: boolean;
		label?: string;
	} = $props();

	const display = $derived(formatHMS(elapsedMs));
</script>

<div class="timer-wrap" class:running>
	<div class="breath-ring" aria-hidden="true"></div>
	<div class="timer-inner">
		<p class="label">{label}</p>
		<p class="digits" aria-live="polite">{display}</p>
	</div>
</div>

<style>
	.timer-wrap {
		position: relative;
		display: grid;
		place-items: center;
		width: min(100%, 22rem);
		aspect-ratio: 1;
		margin-inline: auto;
	}

	.breath-ring {
		position: absolute;
		inset: 0;
		border-radius: 50%;
		border: 2px solid color-mix(in srgb, var(--matcha) 35%, transparent);
		box-shadow: 0 0 0 0 color-mix(in srgb, var(--matcha) 20%, transparent);
		opacity: 0.35;
		transition: opacity 0.6s var(--ease-water);
	}

	.timer-wrap.running .breath-ring {
		opacity: 1;
		animation: breathe 4.8s var(--ease-water) infinite;
	}

	.timer-inner {
		position: relative;
		z-index: 1;
		text-align: center;
		padding: 1.5rem;
	}

	.label {
		font-family: var(--font-ui);
		font-size: 0.95rem;
		color: var(--text-muted);
		margin: 0 0 0.65rem;
		max-width: 16rem;
		line-height: 1.35;
	}

	.digits {
		font-family: var(--font-display);
		font-size: clamp(2.4rem, 8vw, 3.4rem);
		font-weight: 500;
		letter-spacing: 0.04em;
		color: var(--text);
		margin: 0;
		font-variant-numeric: tabular-nums;
		transition: opacity 0.35s var(--ease-water);
	}

	@keyframes breathe {
		0%,
		100% {
			transform: scale(1);
			box-shadow: 0 0 0 0 color-mix(in srgb, var(--matcha) 18%, transparent);
		}
		50% {
			transform: scale(1.035);
			box-shadow: 0 0 28px 6px color-mix(in srgb, var(--matcha) 22%, transparent);
		}
	}
</style>
