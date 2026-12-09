const DURATION_RE = /(?:^|\s)(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours|m|min|mins|minute|minutes)\b/i;

export type QuickCapture = {
	name: string;
	totalRequiredMs: number;
};

/** Parse e.g. "Design 2h", "Write 45m", "Review 1.5h" into name + duration. */
export function parseQuickCapture(input: string): QuickCapture | null {
	const raw = input.trim();
	if (!raw) return null;

	const match = raw.match(DURATION_RE);
	if (!match || match.index == null) {
		return { name: raw, totalRequiredMs: 60 * 60 * 1000 };
	}

	const amount = Number(match[1]);
	const unit = match[2].toLowerCase();
	const isHour = unit.startsWith('h');
	const totalRequiredMs = Math.round(amount * (isHour ? 60 : 1) * 60 * 1000);

	const name = `${raw.slice(0, match.index)} ${raw.slice(match.index + match[0].length)}`
		.replace(/\s+/g, ' ')
		.trim();

	if (!name || totalRequiredMs <= 0) return null;
	return { name, totalRequiredMs };
}
