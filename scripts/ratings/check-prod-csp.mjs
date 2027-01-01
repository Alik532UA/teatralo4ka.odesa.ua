import { existsSync, readFileSync } from 'node:fs';
import kitConfig from '../../kit.config.js';

const FORBIDDEN_HOSTS = ['127.0.0.1', 'localhost'];

function findForbidden(text) {
	return FORBIDDEN_HOSTS.filter((host) => text.toLowerCase().includes(host));
}

if (process.env.RATINGS_E2E_EMULATORS === '1') {
	console.log('ℹ️  RATINGS_E2E_EMULATORS=1: перевірка відсутності локальних хостів у бойовому CSP пропущена.');
	process.exit(0);
}

const errors = [];

const directives = kitConfig?.csp?.directives ?? {};
const directivesText = JSON.stringify(directives);
const configHits = findForbidden(directivesText);
if (configHits.length > 0) {
	errors.push(
		`kit.config.js csp.directives містить заборонені хости емуляторів: ${configHits.join(', ')}`
	);
}

const htmlTargets = process.env.RATINGS_CSP_HTML_PATH
	? [process.env.RATINGS_CSP_HTML_PATH]
	: ['build/ratings/index.html', 'build/ratings/admin/index.html'];

for (const htmlPath of htmlTargets) {
	if (!existsSync(htmlPath)) {
		errors.push(`Файл збірки не знайдено: ${htmlPath}`);
		continue;
	}
	const html = readFileSync(htmlPath, 'utf8');
	const metaMatches = [
		...html.matchAll(/<meta[^>]*http-equiv=["']content-security-policy["'][^>]*>/gi)
	];
	if (metaMatches.length === 0) {
		errors.push(`У ${htmlPath} відсутній meta-тег Content-Security-Policy.`);
		continue;
	}
	for (const match of metaMatches) {
		const metaHits = findForbidden(match[0]);
		if (metaHits.length > 0) {
			errors.push(`${htmlPath} CSP meta містить хости емуляторів: ${metaHits.join(', ')}`);
		}
	}
	const htmlHits = findForbidden(html);
	if (htmlHits.length > 0) {
		errors.push(`${htmlPath} містить локальні хости емуляторів: ${htmlHits.join(', ')}`);
	}
}

if (errors.length > 0) {
	console.error('❌ Перевірка бойового CSP рейтингів не пройшла:');
	for (const err of errors) {
		console.error(`   - ${err}`);
	}
	process.exit(1);
}

console.log('✅ Бойовий CSP рейтингів (kit.config.js + build/ratings/): 127.0.0.1 і localhost відсутні.');
