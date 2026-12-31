/**
 * Затримки повторних спроб автозбереження (01 US-23, 05 §6):
 * 2, 4, 8, 16, 32, 60 с (±20 % джитер), далі кожні 60 с.
 */
const STEPS_MS = [2000, 4000, 8000, 16000, 32000, 60000] as const;

export function retryBackoffMs(tries: number, jitterSeed?: number): number {
	const idx = Math.max(0, Math.min(tries - 1, STEPS_MS.length - 1));
	const base = STEPS_MS[idx];
	const rand = jitterSeed !== undefined ? jitterSeed : Math.random();
	const factor = 0.8 + rand * 0.4; // [0.8, 1.2]
	return Math.round(base * factor);
}

/** Очікуваний час блокування входу після невдалих спроб (04 §3.1). */
export function loginDelaySec(fails: number): number {
	if (fails <= 0) return 0;
	return Math.min(2 ** (fails - 1), 900);
}

/** Форматування зворотного відліку «1 хв 12 с» / «8 с». */
export function formatCountdown(ms: number): string {
	const totalSec = Math.max(0, Math.ceil(ms / 1000));
	const m = Math.floor(totalSec / 60);
	const s = totalSec % 60;
	if (m === 0) return `${s} с`;
	return `${m} хв ${String(s).padStart(2, '0')} с`;
}
