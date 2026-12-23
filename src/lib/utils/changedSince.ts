import type { Timestamp } from 'firebase/firestore';

const isMoment = (value: unknown): value is Timestamp =>
  typeof (value as Timestamp | null)?.toMillis === 'function';

/** Мітки немає в старої статті — звіряти нема з чим, тож це не конфлікт. */
export function changedSince(opened: unknown, current: unknown): boolean {
  if (!isMoment(opened) || !isMoment(current)) return false;
  return opened.toMillis() !== current.toMillis() || opened.nanoseconds !== current.nanoseconds;
}
