import { restoreTask } from '../db';

export type UndoPayload = {
	message: string;
	taskId: number;
	expiresAt: number;
};

export const undoStore = $state<{ current: UndoPayload | null }>({ current: null });
let timerId: ReturnType<typeof setTimeout> | null = null;

export function showUndo(message: string, taskId: number, ttlMs = 5000) {
	if (timerId) clearTimeout(timerId);
	undoStore.current = { message, taskId, expiresAt: Date.now() + ttlMs };
	timerId = setTimeout(() => {
		undoStore.current = null;
		timerId = null;
	}, ttlMs);
}

export function dismissUndo() {
	if (timerId) clearTimeout(timerId);
	timerId = null;
	undoStore.current = null;
}

export async function performUndo() {
	const current = undoStore.current;
	if (!current) return;
	await restoreTask(current.taskId);
	dismissUndo();
}
