export type HourFormat = '12' | '24';

const STORAGE_KEY = 'toki-preferences';

/** Minutes before a schedule block ends to play the warning beep. 0 = off. */
export const WARN_MINUTE_OPTIONS = [0, 5, 10, 15, 20, 30, 45, 60] as const;
export type WarnMinutes = (typeof WARN_MINUTE_OPTIONS)[number];

type Prefs = {
	displayName: string;
	hourFormat: HourFormat;
	alertWarnMinutes: WarnMinutes;
	alertOnEnd: boolean;
	alertSystemNotify: boolean;
};

const DEFAULTS: Prefs = {
	displayName: '',
	hourFormat: '12',
	alertWarnMinutes: 15,
	alertOnEnd: true,
	alertSystemNotify: false
};

function parseWarnMinutes(value: unknown): WarnMinutes {
	const n = typeof value === 'number' ? value : Number(value);
	return (WARN_MINUTE_OPTIONS as readonly number[]).includes(n)
		? (n as WarnMinutes)
		: DEFAULTS.alertWarnMinutes;
}

function load(): Prefs {
	if (typeof localStorage === 'undefined') return { ...DEFAULTS };
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) return { ...DEFAULTS };
		const parsed = JSON.parse(raw) as Partial<Prefs>;
		return {
			displayName: typeof parsed.displayName === 'string' ? parsed.displayName.trim() : '',
			hourFormat: parsed.hourFormat === '24' ? '24' : '12',
			alertWarnMinutes: parseWarnMinutes(parsed.alertWarnMinutes),
			alertOnEnd: parsed.alertOnEnd !== false,
			alertSystemNotify: parsed.alertSystemNotify === true
		};
	} catch {
		return { ...DEFAULTS };
	}
}

function persist() {
	localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...prefs }));
}

export const prefs = $state<Prefs>(load());

export function setDisplayName(name: string) {
	prefs.displayName = name.trim();
	persist();
}

export function setHourFormat(format: HourFormat) {
	prefs.hourFormat = format;
	persist();
}

export function setAlertWarnMinutes(minutes: WarnMinutes) {
	prefs.alertWarnMinutes = minutes;
	persist();
}

export function setAlertOnEnd(on: boolean) {
	prefs.alertOnEnd = on;
	persist();
}

export function setAlertSystemNotify(on: boolean) {
	prefs.alertSystemNotify = on;
	persist();
}
