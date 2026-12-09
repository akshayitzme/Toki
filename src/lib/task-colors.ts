/** Soft, distinct palette aligned with Toki’s calm aesthetic. */
const PALETTE = [
	'#86A082',
	'#7BA0B3',
	'#D4A0A0',
	'#6B76A6',
	'#9B8CB8',
	'#c4a574',
	'#8a9e8a',
	'#b08968',
	'#6d8f8a',
	'#a89078'
];

export function colorForTask(taskId: number): string {
	const idx = Math.abs(taskId) % PALETTE.length;
	return PALETTE[idx]!;
}
