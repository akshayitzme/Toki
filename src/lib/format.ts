export function formatDuration(ms: number): string {
	const totalMin = Math.round(ms / 60000);
	if (totalMin < 60) return `${totalMin}m`;
	const h = Math.floor(totalMin / 60);
	const m = totalMin % 60;
	return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/** Format minutes-from-midnight. Default 12-hour (e.g. 1:10 PM). */
export function formatMinOfDay(min: number, hour12 = true): string {
	const clamped = ((Math.round(min) % 1440) + 1440) % 1440;
	const h24 = Math.floor(clamped / 60);
	const m = clamped % 60;
	const mm = String(m).padStart(2, '0');

	if (!hour12) {
		return `${String(h24).padStart(2, '0')}:${mm}`;
	}

	const period = h24 >= 12 ? 'PM' : 'AM';
	const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
	return `${h12}:${mm} ${period}`;
}

export function toDateKey(d = new Date()): string {
	const y = d.getFullYear();
	const mo = String(d.getMonth() + 1).padStart(2, '0');
	const day = String(d.getDate()).padStart(2, '0');
	return `${y}-${mo}-${day}`;
}

export function addDays(dateKey: string, days: number): string {
	const d = new Date(dateKey + 'T12:00:00');
	d.setDate(d.getDate() + days);
	return toDateKey(d);
}

export function snapMin(min: number, increment = 15): number {
	return Math.round(min / increment) * increment;
}

export function daysUntil(deadline: string): number {
	const today = new Date();
	today.setHours(0, 0, 0, 0);
	const due = new Date(deadline + 'T00:00:00');
	return Math.round((due.getTime() - today.getTime()) / 86400000);
}

/** Calendar remaining until end of deadline day, e.g. "2d 5h left". */
export function formatDeadlineRemaining(deadline: string, now = Date.now()): string {
	const dueEnd = new Date(`${deadline}T23:59:59`).getTime();
	const diff = dueEnd - now;
	const abs = Math.abs(diff);
	const days = Math.floor(abs / 86_400_000);
	const hours = Math.floor((abs % 86_400_000) / 3_600_000);

	if (diff < 0) {
		if (days > 0) return `${days}d ${hours}h overdue`;
		if (hours > 0) return `${hours}h overdue`;
		return 'overdue';
	}
	if (days > 0) return `${days}d ${hours}h left`;
	if (hours > 0) return `${hours}h left`;
	const mins = Math.max(1, Math.floor((abs % 3_600_000) / 60_000));
	return `${mins}m left`;
}
