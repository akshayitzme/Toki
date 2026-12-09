<script lang="ts">
	import { page } from '$app/state';

	const links = [
		{ href: '/', label: 'Focus' },
		{ href: '/tasks', label: 'Tasks' },
		{ href: '/deadlines', label: 'Deadlines' },
		{ href: '/schedule', label: 'Schedule' },
		{ href: '/summary', label: 'Summary' },
		{ href: '/settings', label: 'Settings' }
	];

	function isActive(href: string, pathname: string) {
		if (href === '/') return pathname === '/';
		return pathname.startsWith(href);
	}
</script>

<header class="app-nav">
	<a href="/" class="brand" aria-label="Toki home">
		<img src="/logo-lockup.png" alt="Toki" class="brand-lockup" />
	</a>
	<nav class="nav-links" aria-label="Primary">
		{#each links as link}
			<a
				href={link.href}
				class="nav-link"
				class:active={isActive(link.href, page.url.pathname)}
			>
				{link.label}
			</a>
		{/each}
	</nav>
</header>

<style>
	.app-nav {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 1rem 1.5rem;
		padding: 1.25rem 0 1.75rem;
	}

	.brand {
		display: inline-flex;
		align-items: center;
		text-decoration: none;
	}

	.brand-lockup {
		height: 2.25rem;
		width: auto;
		display: block;
	}

	.nav-links {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
	}

	.nav-link {
		font-family: var(--font-ui);
		font-size: 0.9rem;
		letter-spacing: 0.02em;
		color: var(--text-muted);
		text-decoration: none;
		padding: 0.45rem 0.85rem;
		border-radius: 999px;
		transition:
			color 0.45s var(--ease-water),
			background 0.45s var(--ease-water);
	}

	.nav-link:hover {
		color: var(--text);
		background: color-mix(in srgb, var(--indigo) 10%, transparent);
	}

	.nav-link.active {
		color: var(--text);
		background: color-mix(in srgb, var(--matcha) 18%, transparent);
	}

	@media (max-width: 640px) {
		.brand-lockup {
			height: 1.85rem;
		}

		.nav-link {
			font-size: 0.82rem;
			padding: 0.4rem 0.7rem;
		}
	}
</style>
