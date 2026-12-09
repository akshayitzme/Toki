/** Soft Web Audio beeps — no asset files required. */

let ctx: AudioContext | null = null;
let unlocked = false;

function getCtx(): AudioContext | null {
	if (typeof window === 'undefined') return null;
	if (!ctx) {
		const AC =
			window.AudioContext ||
			(window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
		if (!AC) return null;
		ctx = new AC();
	}
	return ctx;
}

export function isAudioUnlocked() {
	return unlocked;
}

/** Call from a user gesture so later alerts can play while the tab is open. */
export async function unlockAudio(): Promise<boolean> {
	const audio = getCtx();
	if (!audio) return false;
	try {
		if (audio.state === 'suspended') await audio.resume();
		// Nudge output so browsers treat the context as user-activated.
		if (!unlocked && audio.state === 'running') {
			const buffer = audio.createBuffer(1, 1, 22050);
			const src = audio.createBufferSource();
			src.buffer = buffer;
			src.connect(audio.destination);
			src.start(0);
		}
		unlocked = audio.state === 'running';
	} catch {
		unlocked = false;
	}
	return unlocked;
}

function tone(
	audio: AudioContext,
	{
		freq,
		start,
		duration,
		gain = 0.14
	}: { freq: number; start: number; duration: number; gain?: number }
) {
	const osc = audio.createOscillator();
	const g = audio.createGain();
	osc.type = 'sine';
	osc.frequency.value = freq;
	g.gain.setValueAtTime(0.0001, start);
	g.gain.exponentialRampToValueAtTime(gain, start + 0.025);
	g.gain.exponentialRampToValueAtTime(0.0001, start + duration);
	osc.connect(g);
	g.connect(audio.destination);
	osc.start(start);
	osc.stop(start + duration + 0.03);
}

export type BeepKind = 'warn' | 'end' | 'test';

/** Two-note warn before end; three-note chime at end. */
export async function playBeep(kind: BeepKind = 'warn'): Promise<boolean> {
	const ok = await unlockAudio();
	const audio = getCtx();
	if (!audio || !ok) return false;

	const t0 = audio.currentTime + 0.03;
	if (kind === 'warn' || kind === 'test') {
		tone(audio, { freq: 523.25, start: t0, duration: 0.18, gain: 0.14 });
		tone(audio, { freq: 659.25, start: t0 + 0.22, duration: 0.26, gain: 0.16 });
	} else {
		tone(audio, { freq: 523.25, start: t0, duration: 0.16, gain: 0.14 });
		tone(audio, { freq: 659.25, start: t0 + 0.2, duration: 0.16, gain: 0.15 });
		tone(audio, { freq: 783.99, start: t0 + 0.4, duration: 0.32, gain: 0.17 });
	}
	return true;
}
