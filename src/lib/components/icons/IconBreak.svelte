<script lang="ts">
	let { size = 20 }: { size?: number } = $props();
</script>

<svg
	xmlns="http://www.w3.org/2000/svg"
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="2.25"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	<!-- mug -->
	<path d="M5 8h10v7a3.5 3.5 0 0 1-3.5 3.5h-3A3.5 3.5 0 0 1 5 15V8z" />
	<path d="M15 10h1.5a2.5 2.5 0 0 1 0 5H15" />
	<path d="M8 3.5c.4.8.4 1.7 0 2.5M12 3.5c.4.8.4 1.7 0 2.5" />
	<path d="M4 20.5h12" />
</svg>
