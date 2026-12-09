<script lang="ts">
	import { onMount } from 'svelte';
	import { getTask, listSlotsForDate } from '../db';
	import { toDateKey } from '../format';
	import { playBeep, unlockAudio } from '../beep';
	import { showSystemNotification } from '../notify';
	import { prefs } from '../stores/preferences.svelte';

	const FIRED_KEY = 'toki-schedule-alerts-fired';
	const END_GRACE_MS = 90_000;

	type AlertSlot = {
		id: number;
		taskId: number;
		name: string;
		startMin: number;
		endMin: number;
	};

	let slots = $state<AlertSlot[]>([]);
	let toast = $state('');
	let audioReady = $state(false);
	let tickId: ReturnType<typeof setInterval> | null = null;
	let reloadId: ReturnType<typeof setInterval> | null = null;
	let toastId: ReturnType<typeof setTimeout> | null = null;

	function readFired(): Set<string> {
		try {
			const raw = sessionStorage.getItem(FIRED_KEY);
			if (!raw) return new Set();
			const parsed = JSON.parse(raw) as string[];
			return new Set(Array.isArray(parsed) ? parsed : []);
		} catch {
			return new Set();
		}
	}

	function writeFired(set: Set<string>) {
		sessionStorage.setItem(FIRED_KEY, JSON.stringify([...set]));
	}

	function markFired(key: string) {
		const set = readFired();
		set.add(key);
		writeFired(set);
	}

	function wasFired(key: string) {
		return readFired().has(key);
	}

	function dayStartMs(dateKey: string) {
		return new Date(`${dateKey}T00:00:00`).getTime();
	}

	function showToast(message: string) {
		toast = message;
		if (toastId) clearTimeout(toastId);
		toastId = setTimeout(() => {
			toast = '';
		}, 4200);
	}

	async function reloadSlots() {
		const raw = await listSlotsForDate(toDateKey());
		const views: AlertSlot[] = [];
		for (const slot of raw) {
			if (slot.id == null) continue;
			const task = await getTask(slot.taskId);
			views.push({
				id: slot.id,
				taskId: slot.taskId,
				name: task?.name ?? 'Scheduled task',
				startMin: slot.startMin,
				endMin: slot.endMin
			});
		}
		slots = views;
	}

	async function fire(
		kind: 'warn' | 'end',
		title: string,
		body: string,
		key: string
	) {
		markFired(key);
		const played = await playBeep(kind);
		audioReady = played;
		if (prefs.alertSystemNotify) {
			showSystemNotification(title, body, key);
		}
		showToast(played ? body : `${body} — tap once to enable sound`);
	}

	function checkAlerts() {
		const dateKey = toDateKey();
		const base = dayStartMs(dateKey);
		const now = Date.now();
		const warnMins = prefs.alertWarnMinutes;

		for (const slot of slots) {
			const endAt = base + slot.endMin * 60_000;
			const startAt = base + slot.startMin * 60_000;
			if (endAt <= startAt) continue;

			if (warnMins > 0) {
				const warnAt = endAt - warnMins * 60_000;
				const warnKey = `${dateKey}:${slot.id}:warn`;
				if (now >= warnAt && now < endAt && !wasFired(warnKey)) {
					void fire(
						'warn',
						'Toki · ending soon',
						`“${slot.name}” ends in ${warnMins} min`,
						warnKey
					);
				}
			}

			if (prefs.alertOnEnd) {
				const endKey = `${dateKey}:${slot.id}:end`;
				if (now >= endAt && now < endAt + END_GRACE_MS && !wasFired(endKey)) {
					void fire('end', 'Toki · block ended', `“${slot.name}” has ended`, endKey);
				}
			}
		}
	}

	onMount(() => {
		const tryUnlock = () => {
			void unlockAudio().then((ok) => {
				if (ok) audioReady = true;
			});
		};
		const onVisible = () => {
			if (document.visibilityState === 'visible') void reloadSlots().then(checkAlerts);
		};

		window.addEventListener('pointerdown', tryUnlock);
		window.addEventListener('keydown', tryUnlock);
		document.addEventListener('visibilitychange', onVisible);

		void reloadSlots().then(checkAlerts);
		tickId = setInterval(checkAlerts, 1000);
		reloadId = setInterval(() => {
			void reloadSlots();
		}, 15_000);

		return () => {
			window.removeEventListener('pointerdown', tryUnlock);
			window.removeEventListener('keydown', tryUnlock);
			document.removeEventListener('visibilitychange', onVisible);
			if (tickId) clearInterval(tickId);
			if (reloadId) clearInterval(reloadId);
			if (toastId) clearTimeout(toastId);
		};
	});
</script>

{#if toast}
	<div class="alert-toast" role="status" aria-live="polite">
		{toast}
		{#if !audioReady}
			<span class="hint"> · click once to enable sound</span>
		{/if}
	</div>
{/if}

<style>
	.alert-toast {
		position: fixed;
		left: 50%;
		bottom: 1.35rem;
		transform: translateX(-50%);
		z-index: 60;
		max-width: min(28rem, calc(100% - 2rem));
		padding: 0.75rem 1.1rem;
		border-radius: 999px;
		background: var(--surface);
		color: var(--text);
		box-shadow: var(--shadow-paper);
		font-family: var(--font-ui);
		font-size: 0.9rem;
		text-align: center;
		border: 1px solid color-mix(in srgb, var(--matcha) 35%, transparent);
	}

	.hint {
		color: var(--text-muted);
		font-size: 0.82rem;
	}
</style>
