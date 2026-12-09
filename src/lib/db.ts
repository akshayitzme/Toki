import Dexie, { type EntityTable } from 'dexie';

export type TaskType = 'once' | 'daily';
export type TaskStatus = 'active' | 'completed';

export interface Task {
	id?: number;
	name: string;
	/** Freeform notes — editable any time. */
	notes: string;
	type: TaskType;
	totalRequiredMs: number;
	remainingMs: number;
	deadline: string | null;
	status: TaskStatus;
	deletedAt: number | null;
	createdAt: number;
	updatedAt: number;
}

export interface TimeLog {
	id?: number;
	taskId: number;
	startTime: number;
	endTime: number;
	durationMs: number;
}

export interface ScheduleSlot {
	id?: number;
	taskId: number;
	date: string; // YYYY-MM-DD
	startMin: number; // minutes from midnight
	endMin: number;
}

export type TimerMode = 'running' | 'break';

export interface ActiveTimer {
	id: number; // always 1
	taskId: number;
	startTime: number;
	/** `break` = segment logged; waiting to resume same task */
	mode?: TimerMode;
}

export type TokiExport = {
	version: 1;
	exportedAt: number;
	tasks: Task[];
	timeLogs: TimeLog[];
	scheduleSlots: ScheduleSlot[];
	activeTimer: ActiveTimer | null;
};

class TokiDB extends Dexie {
	tasks!: EntityTable<Task, 'id'>;
	timeLogs!: EntityTable<TimeLog, 'id'>;
	scheduleSlots!: EntityTable<ScheduleSlot, 'id'>;
	activeTimer!: EntityTable<ActiveTimer, 'id'>;

	constructor() {
		super('toki');
		this.version(1).stores({
			tasks: '++id, name, type, totalRequiredMs, remainingMs, deadline, status, deletedAt, createdAt, updatedAt',
			timeLogs: '++id, taskId, startTime, endTime, durationMs',
			scheduleSlots: '++id, taskId, date, startMin, endMin',
			activeTimer: 'id, taskId, startTime'
		});
		this.version(2)
			.stores({
				tasks: '++id, name, type, totalRequiredMs, remainingMs, deadline, status, deletedAt, createdAt, updatedAt',
				timeLogs: '++id, taskId, startTime, endTime, durationMs',
				scheduleSlots: '++id, taskId, date, startMin, endMin',
				activeTimer: 'id, taskId, startTime'
			})
			.upgrade(async (tx) => {
				await tx
					.table('tasks')
					.toCollection()
					.modify((task: { notes?: string }) => {
						if (task.notes == null) task.notes = '';
					});
			});
	}
}

export const db = new TokiDB();

export function now() {
	return Date.now();
}

export async function listActiveTasks(): Promise<Task[]> {
	const tasks = await db.tasks.filter((t) => t.deletedAt == null && t.status === 'active').toArray();
	return tasks.sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Sort active tasks by earliest schedule slot start; unscheduled tasks keep updatedAt order at the end. */
export function orderTasksBySchedule(
	tasks: Task[],
	slots: { taskId: number; startMin: number }[]
): Task[] {
	const startByTask = new Map<number, number>();
	for (const slot of slots) {
		const prev = startByTask.get(slot.taskId);
		if (prev == null || slot.startMin < prev) startByTask.set(slot.taskId, slot.startMin);
	}
	return [...tasks].sort((a, b) => {
		const aStart = a.id != null ? startByTask.get(a.id) : undefined;
		const bStart = b.id != null ? startByTask.get(b.id) : undefined;
		if (aStart != null && bStart != null) return aStart - bStart;
		if (aStart != null) return -1;
		if (bStart != null) return 1;
		return b.updatedAt - a.updatedAt;
	});
}

export async function listTasksWithDeadlines(): Promise<Task[]> {
	const tasks = await db.tasks
		.filter((t) => t.deletedAt == null && t.status === 'active' && t.deadline != null)
		.toArray();
	return tasks.sort((a, b) => (a.deadline ?? '').localeCompare(b.deadline ?? ''));
}

export async function getTask(id: number): Promise<Task | undefined> {
	return db.tasks.get(id);
}

export async function createTask(input: {
	name: string;
	type: TaskType;
	totalRequiredMs: number;
	deadline?: string | null;
	notes?: string;
}): Promise<number> {
	const ts = now();
	const id = await db.tasks.add({
		name: input.name.trim(),
		notes: (input.notes ?? '').trim(),
		type: input.type,
		totalRequiredMs: input.totalRequiredMs,
		remainingMs: input.totalRequiredMs,
		deadline: input.deadline ?? null,
		status: 'active',
		deletedAt: null,
		createdAt: ts,
		updatedAt: ts
	});
	return id as number;
}

export async function updateTaskNotes(id: number, notes: string): Promise<void> {
	await db.tasks.update(id, { notes: notes.trimEnd(), updatedAt: now() });
}

export async function updateTask(id: number, patch: Partial<Task>): Promise<void> {
	await db.tasks.update(id, { ...patch, updatedAt: now() });
}

export async function softDeleteTask(id: number): Promise<void> {
	await db.tasks.update(id, { deletedAt: now(), updatedAt: now() });
	const timer = await db.activeTimer.get(1);
	if (timer?.taskId === id) {
		await db.activeTimer.delete(1);
	}
}

export async function restoreTask(id: number): Promise<void> {
	await db.tasks.update(id, { deletedAt: null, updatedAt: now() });
}

export async function completeTask(id: number): Promise<void> {
	await db.tasks.update(id, { status: 'completed', remainingMs: 0, updatedAt: now() });
	const timer = await db.activeTimer.get(1);
	if (timer?.taskId === id) {
		await db.activeTimer.delete(1);
	}
}

export async function getActiveTimer(): Promise<ActiveTimer | undefined> {
	return db.activeTimer.get(1);
}

export async function setActiveTimer(
	taskId: number,
	startTime: number,
	mode: TimerMode = 'running'
): Promise<void> {
	await db.activeTimer.put({ id: 1, taskId, startTime, mode });
}

export async function clearActiveTimer(): Promise<void> {
	await db.activeTimer.delete(1);
}

export async function setBreakTimer(taskId: number): Promise<void> {
	await db.activeTimer.put({ id: 1, taskId, startTime: 0, mode: 'break' });
}

export async function addTimeLog(
	taskId: number,
	startTime: number,
	endTime: number
): Promise<number> {
	const durationMs = Math.max(0, endTime - startTime);
	const id = await db.timeLogs.add({ taskId, startTime, endTime, durationMs });
	return id as number;
}

export type DaySegment = {
	taskId: number;
	name: string;
	startTime: number;
	endTime: number;
	durationMs: number;
};

export type DayTaskRollup = {
	taskId: number;
	name: string;
	notes: string;
	durationMs: number;
	segments: number;
};

export type DaySummary = {
	dateKey: string;
	totalMs: number;
	segmentCount: number;
	tasks: DayTaskRollup[];
	segments: DaySegment[];
};

function dayBounds(dateKey: string): { start: number; end: number } {
	const start = new Date(`${dateKey}T00:00:00`).getTime();
	return { start, end: start + 86_400_000 };
}

/** Logs that overlap the local calendar day, clipped to that day. */
export async function getDaySummary(dateKey: string): Promise<DaySummary> {
	const { start, end } = dayBounds(dateKey);
	const logs = await db.timeLogs.toArray();
	const overlapping = logs
		.filter((l) => l.startTime < end && l.endTime > start)
		.sort((a, b) => a.startTime - b.startTime);

	const taskIds = [...new Set(overlapping.map((l) => l.taskId))];
	const taskRows = await db.tasks.bulkGet(taskIds);
	const nameById = new Map<number, string>();
	const notesById = new Map<number, string>();
	taskIds.forEach((id, i) => {
		nameById.set(id, taskRows[i]?.name ?? `Task #${id}`);
		notesById.set(id, (taskRows[i]?.notes ?? '').trim());
	});

	const segments: DaySegment[] = overlapping.map((l) => {
		const clippedStart = Math.max(l.startTime, start);
		const clippedEnd = Math.min(l.endTime, end);
		return {
			taskId: l.taskId,
			name: nameById.get(l.taskId) ?? `Task #${l.taskId}`,
			startTime: clippedStart,
			endTime: clippedEnd,
			durationMs: Math.max(0, clippedEnd - clippedStart)
		};
	});

	const byTask = new Map<number, DayTaskRollup>();
	for (const seg of segments) {
		const row = byTask.get(seg.taskId) ?? {
			taskId: seg.taskId,
			name: seg.name,
			notes: notesById.get(seg.taskId) ?? '',
			durationMs: 0,
			segments: 0
		};
		row.durationMs += seg.durationMs;
		row.segments += 1;
		byTask.set(seg.taskId, row);
	}

	const tasks = [...byTask.values()].sort((a, b) => b.durationMs - a.durationMs);
	const totalMs = tasks.reduce((sum, t) => sum + t.durationMs, 0);

	return {
		dateKey,
		totalMs,
		segmentCount: segments.length,
		tasks,
		segments
	};
}

export async function listSlotsForDate(date: string): Promise<ScheduleSlot[]> {
	const slots = await db.scheduleSlots.where('date').equals(date).toArray();
	return slots.sort((a, b) => a.startMin - b.startMin);
}

export async function createSlot(input: {
	taskId: number;
	date: string;
	startMin: number;
	endMin: number;
}): Promise<number> {
	const id = await db.scheduleSlots.add(input);
	return id as number;
}

export async function updateSlot(
	id: number,
	patch: Partial<Pick<ScheduleSlot, 'startMin' | 'endMin' | 'date' | 'taskId'>>
): Promise<void> {
	await db.scheduleSlots.update(id, patch);
}

export async function deleteSlot(id: number): Promise<void> {
	await db.scheduleSlots.delete(id);
}

export function slotsOverlap(
	a: { startMin: number; endMin: number },
	b: { startMin: number; endMin: number }
): boolean {
	return a.startMin < b.endMin && b.startMin < a.endMin;
}

export async function exportAll(): Promise<TokiExport> {
	const [tasks, timeLogs, scheduleSlots, activeTimer] = await Promise.all([
		db.tasks.toArray(),
		db.timeLogs.toArray(),
		db.scheduleSlots.toArray(),
		db.activeTimer.get(1)
	]);
	return {
		version: 1,
		exportedAt: now(),
		tasks,
		timeLogs,
		scheduleSlots,
		activeTimer: activeTimer ?? null
	};
}

export async function importReplace(data: TokiExport): Promise<void> {
	await db.transaction('rw', db.tasks, db.timeLogs, db.scheduleSlots, db.activeTimer, async () => {
		await Promise.all([
			db.tasks.clear(),
			db.timeLogs.clear(),
			db.scheduleSlots.clear(),
			db.activeTimer.clear()
		]);
		if (data.tasks.length) {
			await db.tasks.bulkAdd(
				data.tasks.map((t) => ({
					...t,
					notes: typeof t.notes === 'string' ? t.notes : ''
				}))
			);
		}
		if (data.timeLogs.length) await db.timeLogs.bulkAdd(data.timeLogs);
		if (data.scheduleSlots.length) await db.scheduleSlots.bulkAdd(data.scheduleSlots);
		if (data.activeTimer) await db.activeTimer.put(data.activeTimer);
	});
}
