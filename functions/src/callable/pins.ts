import { onCall } from 'firebase-functions/v2/https';
import { db, requireAdmin } from '../lib/auth.ts';
import { ADMIN_CALLABLE_OPTS } from '../lib/env.ts';

/** Чинні PIN для таблиці адміна (D-24). PIN, виданих до D-24, тут немає: від них лишився тільки хеш. */
export const adminGetPins = onCall(ADMIN_CALLABLE_OPTS, async (request) => {
	requireAdmin(request);
	const snap = await db().collection('teacherAuth').get();
	const pins: Record<string, string> = {};
	for (const doc of snap.docs) {
		const pin: unknown = doc.data().pin;
		if (typeof pin === 'string') pins[doc.id] = pin;
	}
	return { pins };
});
