<script lang="ts">
	import { playBeep } from '#lib/beep';
	import { exportAll, importReplace, type TokiExport } from '#lib/db';
	import {
		notificationPermission,
		notificationSupport,
		requestNotificationPermission,
		showSystemNotification
	} from '#lib/notify';
	import {
		prefs,
		setAlertOnEnd,
		setAlertSystemNotify,
		setAlertWarnMinutes,
		setDisplayName,
		setHourFormat,
		WARN_MINUTE_OPTIONS,
		type HourFormat,
		type WarnMinutes
	} from '#lib/stores/preferences.svelte';

	let status = $state('');
	let importing = $state(false);
	let beepNote = $state('');
	let notifyNote = $state('');
	let notifPerm = $state(notificationPermission());
	let nameDraft = $state(prefs.displayName);

	async function onExport() {
		const data = await exportAll();
		const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `toki-backup-${new Date().toISOString().slice(0, 10)}.json`;
		a.click();
		URL.revokeObjectURL(url);
		status = 'Backup downloaded.';
	}

	async function onImport(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;

		const ok = confirm('Import will replace all local Toki data with this file. Continue?');
		if (!ok) {
			input.value = '';
			return;
		}

		importing = true;
		status = '';
		try {
			const text = await file.text();
			const data = JSON.parse(text) as TokiExport;
			if (!data || data.version !== 1 || !Array.isArray(data.tasks)) {
				throw new Error('Unrecognized backup format');
			}
			await importReplace(data);
			status = 'Import complete. Data replaced.';
		} catch (err) {
			status = err instanceof Error ? err.message : 'Import failed.';
		} finally {
			importing = false;
			input.value = '';
		}
	}

	function onNameInput(e: Event) {
		nameDraft = (e.currentTarget as HTMLInputElement).value;
	}

	function onNameBlur() {
		setDisplayName(nameDraft);
		nameDraft = prefs.displayName;
	}

	function onHourFormat(e: Event) {
		const value = (e.currentTarget as HTMLSelectElement).value as HourFormat;
		setHourFormat(value);
	}

	function onWarnMinutes(e: Event) {
		const value = Number((e.currentTarget as HTMLSelectElement).value) as WarnMinutes;
		setAlertWarnMinutes(value);
	}

	function onAlertOnEnd(e: Event) {
		setAlertOnEnd((e.currentTarget as HTMLInputElement).checked);
	}

	async function onSystemNotify(e: Event) {
		const checked = (e.currentTarget as HTMLInputElement).checked;
		notifyNote = '';
		if (!checked) {
			setAlertSystemNotify(false);
			return;
		}
		if (!notificationSupport()) {
			setAlertSystemNotify(false);
			(e.currentTarget as HTMLInputElement).checked = false;
			notifyNote = 'This browser does not support system notifications.';
			return;
		}
		const perm = await requestNotificationPermission();
		notifPerm = perm;
		if (perm !== 'granted') {
			setAlertSystemNotify(false);
			(e.currentTarget as HTMLInputElement).checked = false;
			notifyNote =
				perm === 'denied'
					? 'Notifications are blocked. Allow them in the browser site settings.'
					: 'Permission was not granted.';
			return;
		}
		setAlertSystemNotify(true);
		notifyNote = 'System notifications enabled.';
	}

	async function onTestBeep() {
		beepNote = '';
		const played = await playBeep('test');
		beepNote = played
			? 'Played a sample warning beep.'
			: 'Could not play sound — click the page once, then try again.';
	}

	function onTestNotify() {
		notifyNote = '';
		const ok = showSystemNotification(
			'Toki · test',
			'System notifications are working.',
			'toki-test'
		);
		notifyNote = ok
			? 'Sent a test notification.'
			: 'Allow notifications first, then try again.';
		notifPerm = notificationPermission();
	}
</script>

<section>
	<h1 class="page-title">Settings</h1>
	<p class="page-sub">Your data stays on this device. Keep a spare copy nearby.</p>

	<div class="surface-panel stack">
		<div>
			<h2>Your name</h2>
			<p>Used in the Focus greeting and on day summaries.</p>
			<label class="field format">
				Display name
				<input
					type="text"
					placeholder="e.g. Akshay"
					autocomplete="nickname"
					maxlength="40"
					value={nameDraft}
					oninput={onNameInput}
					onblur={onNameBlur}
				/>
			</label>
		</div>
		<div>
			<h2>Time format</h2>
			<p>How times are written across Toki (labels, schedule, summary).</p>
			<label class="field format">
				Display
				<select value={prefs.hourFormat} onchange={onHourFormat}>
					<option value="12">12-hour (1:10 PM)</option>
					<option value="24">24-hour (13:10)</option>
				</select>
			</label>
		</div>
		<div>
			<h2>Schedule alerts</h2>
			<p>
				While Toki stays open in this tab: beep before a scheduled block ends (default 15 min), beep
				again when it ends, and optionally send a system notification.
			</p>
			<label class="field format">
				Warn before end
				<select value={String(prefs.alertWarnMinutes)} onchange={onWarnMinutes}>
					{#each WARN_MINUTE_OPTIONS as mins}
						<option value={String(mins)}>
							{mins === 0 ? 'Off' : `${mins} minutes`}
						</option>
					{/each}
				</select>
			</label>
			<label class="check">
				<input type="checkbox" checked={prefs.alertOnEnd} onchange={onAlertOnEnd} />
				Beep when a block ends
			</label>
			<label class="check">
				<input
					type="checkbox"
					checked={prefs.alertSystemNotify}
					onchange={onSystemNotify}
				/>
				Also send system notifications
			</label>
			{#if notifPerm === 'denied'}
				<p class="beep-note warn">Notifications are blocked for this site in your browser.</p>
			{/if}
			<div class="btn-row">
				<button type="button" class="btn matcha" onclick={onTestBeep}>Test beep</button>
				{#if prefs.alertSystemNotify}
					<button type="button" class="btn" onclick={onTestNotify}>Test notification</button>
				{/if}
			</div>
			{#if beepNote}
				<p class="beep-note">{beepNote}</p>
			{/if}
			{#if notifyNote}
				<p class="beep-note">{notifyNote}</p>
			{/if}
		</div>
		<div>
			<h2>Backup</h2>
			<p>Export everything as JSON — tasks, logs, schedule, and active timer.</p>
			<button type="button" class="btn matcha" onclick={onExport}>Export to JSON</button>
		</div>
		<div>
			<h2>Restore</h2>
			<p>Import replaces all current local data.</p>
			<label class="btn file">
				{importing ? 'Importing…' : 'Import from JSON'}
				<input type="file" accept="application/json,.json" hidden onchange={onImport} />
			</label>
		</div>
		{#if status}
			<p class="status">{status}</p>
		{/if}
	</div>
</section>

<style>
	.stack {
		display: flex;
		flex-direction: column;
		gap: 1.75rem;
	}

	h2 {
		margin: 0 0 0.35rem;
		font-size: 1.15rem;
	}

	p {
		margin: 0 0 0.85rem;
		color: var(--text-muted);
		font-size: 0.92rem;
		line-height: 1.45;
	}

	.format {
		max-width: 16rem;
	}

	.check {
		display: flex;
		align-items: center;
		gap: 0.55rem;
		margin: 0.85rem 0 0.85rem;
		font-size: 0.92rem;
		color: var(--text);
		cursor: pointer;
	}

	.check input {
		width: 1rem;
		height: 1rem;
		accent-color: var(--matcha);
	}

	.beep-note {
		margin: 0.55rem 0 0;
		color: var(--matcha);
		font-size: 0.88rem;
	}

	.beep-note.warn {
		color: color-mix(in srgb, var(--sakura) 70%, #a14d4d);
	}

	.btn-row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.55rem;
		margin-top: 0.35rem;
	}

	.file {
		display: inline-flex;
		cursor: pointer;
	}

	.status {
		margin: 0;
		color: var(--matcha);
		font-size: 0.9rem;
	}
</style>
