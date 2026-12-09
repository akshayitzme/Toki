import {
	addTimeLog,
	clearActiveTimer,
	createTask,
	getActiveTimer,
	getTask,
	setActiveTimer,
	setBreakTimer,
	updateTask,
	type Task
} from './db';

export function formatHMS(ms: number): string {
	const totalSec = Math.max(0, Math.floor(ms / 1000));
	const h = Math.floor(totalSec / 3600);
	const m = Math.floor((totalSec % 3600) / 60);
	const s = totalSec % 60;
	return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':');
}

export function elapsedSince(startTime: number, at = Date.now()): number {
	return Math.max(0, at - startTime);
}

export async function startTimer(taskId: number): Promise<void> {
	const existing = await getActiveTimer();
	if (existing) {
		if (existing.mode === 'break' && existing.taskId === taskId) {
			await setActiveTimer(taskId, Date.now(), 'running');
			return;
		}
		if (existing.mode !== 'break' && existing.taskId === taskId) return;
		if (existing.mode !== 'break') await stopTimer();
		else await clearActiveTimer();
	}
	await setActiveTimer(taskId, Date.now(), 'running');
}

async function finalizeSegment(timer: {
	taskId: number;
	startTime: number;
}): Promise<{ task: Task; loggedMs: number } | null> {
	const end = Date.now();
	const loggedMs = elapsedSince(timer.startTime, end);
	if (loggedMs > 0) {
		await addTimeLog(timer.taskId, timer.startTime, end);
	}

	const task = await getTask(timer.taskId);
	if (task && loggedMs > 0) {
		const remainingMs = Math.max(0, task.remainingMs - loggedMs);
		await updateTask(timer.taskId, {
			remainingMs,
			status: remainingMs === 0 ? 'completed' : task.status
		});
	}

	const updated = await getTask(timer.taskId);
	return updated ? { task: updated, loggedMs } : null;
}

export async function stopTimer(): Promise<{ task: Task; loggedMs: number } | null> {
	const timer = await getActiveTimer();
	if (!timer) return null;

	if (timer.mode === 'break') {
		await clearActiveTimer();
		const task = await getTask(timer.taskId);
		return task ? { task, loggedMs: 0 } : null;
	}

	const result = await finalizeSegment(timer);
	await clearActiveTimer();
	return result;
}

/** Log current segment and park the task on break (time is split across logs). */
export async function takeBreak(): Promise<{ task: Task; loggedMs: number } | null> {
	const timer = await getActiveTimer();
	if (!timer || timer.mode === 'break') return null;

	const result = await finalizeSegment(timer);
	await setBreakTimer(timer.taskId);
	return result;
}

export async function resumeFromBreak(): Promise<void> {
	const timer = await getActiveTimer();
	if (!timer || timer.mode !== 'break') return;
	await setActiveTimer(timer.taskId, Date.now(), 'running');
}

/**
 * Pause the current task (log its open segment) and immediately start another.
 * Break time is not attributed; an open break is cleared before the switch.
 */
export async function switchToTask(taskId: number): Promise<{
	previous: { task: Task; loggedMs: number } | null;
}> {
	const existing = await getActiveTimer();
	if (!existing) {
		await setActiveTimer(taskId, Date.now(), 'running');
		return { previous: null };
	}

	if (existing.taskId === taskId) {
		if (existing.mode === 'break') await resumeFromBreak();
		return { previous: null };
	}

	let previous: { task: Task; loggedMs: number } | null = null;
	if (existing.mode === 'break') {
		await clearActiveTimer();
	} else {
		previous = await finalizeSegment(existing);
		await clearActiveTimer();
	}

	await setActiveTimer(taskId, Date.now(), 'running');
	return { previous };
}

/** Stop current timer, log progress, create a new once-task for leftover remaining time. */
export async function rolloverToNext(): Promise<{
	logged: { task: Task; loggedMs: number } | null;
	newTaskId: number | null;
}> {
	const timer = await getActiveTimer();
	if (!timer) return { logged: null, newTaskId: null };

	const taskBefore = await getTask(timer.taskId);
	const logged = await stopTimer();
	if (!logged || !taskBefore) return { logged, newTaskId: null };

	const leftover = logged.task.remainingMs;
	if (leftover <= 0) return { logged, newTaskId: null };

	const tomorrow = new Date();
	tomorrow.setDate(tomorrow.getDate() + 1);
	const deadline = tomorrow.toISOString().slice(0, 10);

	const newTaskId = await createTask({
		name: `${taskBefore.name} (continued)`,
		type: 'once',
		totalRequiredMs: leftover,
		deadline
	});

	return { logged, newTaskId };
}
