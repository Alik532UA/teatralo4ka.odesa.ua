/**
 * Створення акаунта адміністратора рейтингової системи (04 §3.3).
 *
 * Використання:
 *   node scripts/ratings/create-admin.mjs admin@example.com "VeryStrongPassword14+"
 */
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const [email, password] = process.argv.slice(2);
if (!email || !password || password.length < 14) {
	console.error('Використання: node scripts/ratings/create-admin.mjs <email> <пароль ≥ 14 символів>');
	process.exit(2);
}

const projectId = process.env.GCLOUD_PROJECT ?? 'demo-ratings';
if (getApps().length === 0) initializeApp({ projectId });

const auth = getAuth();
const user = await auth.createUser({ email, password, emailVerified: true });
await auth.setCustomUserClaims(user.uid, { role: 'admin' });
console.log(`Created admin user ${user.uid} (${email}) with role=admin in project ${projectId}.`);
