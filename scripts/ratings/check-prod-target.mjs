import { readFileSync } from 'node:fs';

const targetPath = process.env.RATINGS_TARGET_PATH || 'src/lib/ratings/firebase/ratings-target.json';
const target = JSON.parse(readFileSync(targetPath, 'utf8'));
const projectId = String(target.projectId ?? '');
const isDemo = projectId.startsWith('demo-');

if (isDemo && process.env.RATINGS_REQUIRE_PROD === '1') {
	console.error(
		`❌ ratings-target.json вказує на демо-проєкт "${projectId}", але встановлено RATINGS_REQUIRE_PROD=1.`
	);
	process.exit(1);
}

if (isDemo) {
	console.warn(
		`⚠️  Рейтингова система налаштована на демо-проєкт "${projectId}" (не для бойового запуску).`
	);
} else {
	console.log(`✅ Рейтингова система: проєкт "${projectId}", регіон "${target.region}".`);
}
