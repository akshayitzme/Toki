<script lang="ts">
	import './layout.css';
	import AppNav from '#lib/components/AppNav.svelte';
	import ScheduleAlerts from '#lib/components/ScheduleAlerts.svelte';
	import UndoToast from '#lib/components/UndoToast.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<title>Toki</title>
	<meta name="description" content="Calm personal time tracker" />
	<link rel="icon" href="/favicon.png" />
	<link rel="apple-touch-icon" href="/icon-192.png" />
</svelte:head>

<div id="toki-app">
	<AppNav />
	<main>
		{@render children()}
	</main>
	<footer class="credits">
		<p>
			Crafted with <span class="heart" aria-hidden="true">❤️</span>
			<span class="sr-only">love</span>
			by
			<a
				href="https://github.com/akshayitzme"
				target="_blank"
				rel="noopener noreferrer"
			>
				Akshay
			</a>
		</p>
	</footer>
</div>

<ScheduleAlerts />
<UndoToast />

<style>
	.credits {
		margin-top: auto;
		padding: 2.25rem 0 0.25rem;
		text-align: center;
	}

	.credits p {
		margin: 0;
		font-size: 0.82rem;
		letter-spacing: 0.02em;
		color: var(--text-muted);
	}

	.heart {
		display: inline-block;
		margin: 0 0.1rem;
	}

	.credits a {
		color: var(--text);
		text-decoration: none;
		border-bottom: 1px solid color-mix(in srgb, var(--clay) 30%, transparent);
		transition:
			color 0.35s var(--ease-water),
			border-color 0.35s var(--ease-water);
	}

	.credits a:hover {
		color: var(--indigo);
		border-bottom-color: var(--indigo);
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}
</style>
