import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * DEPENDENCIES-v9 § 6 — GATE-DEPS.
 *
 * Єдиний гейт пакета, якого в проєкті не було зовсім. Він дешевий і ловить те,
 * що не видно ніде більше: `package.json` не читає ані `svelte-check`, ані
 * ESLint, а `npm ci` мовчить про все, крім розбіжності з lockfile.
 *
 * Кожен пункт нижче — про клас помилки, а не про смак:
 *   • два lockfile у корені — це дві різні збірки, і яка з них поїде, залежить
 *     від того, чим запустили;
 *   • інструмент у `dependencies` розширює поверхню, яку рахує `npm audit`
 *     з `--omit=dev`, тобто робить звіт про вразливості неправильним;
 *   • `latest`/`*` роблять збірку невідтворюваною мовчки — учора зелена, сьогодні ні;
 *   • розбіжність версії Node між CI, `.nvmrc` та `engines` дає падіння, яке
 *     локально не відтворюється взагалі.
 */
const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as {
	engines?: Record<string, string>;
	dependencies?: Record<string, string>;
	devDependencies?: Record<string, string>;
};

/** Найбільший мажор із діапазону виду `>=24` або `>=24.0.0`; null, якщо форма інша. */
function majorOfRange(range: string): number | null {
	const m = /^>=\s*(\d+)(?:\.|$)/.exec(range.trim());
	return m ? Number(m[1]) : null;
}

describe('залежності', () => {
	it('знаходить package.json — перевірка жива', () => {
		expect(Object.keys(pkg.dependencies ?? {}).length).toBeGreaterThan(0);
		expect(Object.keys(pkg.devDependencies ?? {}).length).toBeGreaterThan(0);
	});

	it('один менеджер пакетів (§ 2.1)', () => {
		const locks = ['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lockb'].filter(
			(f) => existsSync(f)
		);
		expect(locks, `знайдено кілька lockfile: ${locks.join(', ')}`).toHaveLength(1);
	});

	it('інструменти збірки не в dependencies (§ 2.2)', () => {
		const runtime = Object.keys(pkg.dependencies ?? {});
		const buildOnly = runtime.filter((d) =>
			/^(vite|vitest|typescript|svelte-check|@sveltejs\/(kit|adapter|vite-plugin)|eslint|prettier|@playwright|@types\/)/.test(
				d
			)
		);
		expect(
			buildOnly,
			`мають бути у devDependencies — інакше npm audit --omit=dev рахує не ту поверхню: ${buildOnly.join(', ')}`
		).toEqual([]);
	});

	it('немає плаваючих версій (§ 2.3)', () => {
		const all = { ...pkg.dependencies, ...pkg.devDependencies };
		const floating = Object.entries(all)
			.filter(([, v]) => v === '*' || v === 'latest' || v === '')
			.map(([k]) => k);
		expect(floating, `невідтворювані версії: ${floating.join(', ')}`).toEqual([]);
	});

	it('версія Node однакова в engines, .nvmrc і CI (§ 2.3)', () => {
		const engines = pkg.engines?.node;
		expect(engines, 'у package.json немає engines.node').toBeDefined();

		const enginesMajor = majorOfRange(engines as string);
		expect(enginesMajor, `engines.node="${engines}" не у формі ">=X.Y.Z"`).not.toBeNull();

		expect(existsSync('.nvmrc'), 'немає .nvmrc — локальна версія ні з чим не звіряється').toBe(
			true
		);
		const nvmrcMajor = Number(readFileSync('.nvmrc', 'utf8').trim().replace(/^v/, '').split('.')[0]);
		expect(nvmrcMajor, `.nvmrc не містить номера версії`).not.toBeNaN();

		const workflows = readdirSync('.github/workflows').filter((f) => /\.ya?ml$/.test(f));
		const workflowTexts = workflows.map((f) => ({
			file: f,
			text: readFileSync(`.github/workflows/${f}`, 'utf8')
		}));
		const hardcoded = workflowTexts
			.flatMap(({ file, text }) =>
				[...text.matchAll(/node-version:\s*["']?v?(\d+)/g)].map((m) => `${file}: ${m[1]}`)
			);
		expect(
			hardcoded,
			`у workflow захардкоджено node-version замість node-version-file: .nvmrc:\n${hardcoded.join('\n')}`
		).toEqual([]);

		const usesNvmrc = workflowTexts.filter(({ text }) =>
			/node-version-file:\s*["']?\.nvmrc["']?/.test(text)
		);
		expect(usesNvmrc.length, 'у workflow не знайдено node-version-file: .nvmrc — перевірка мертва').toBeGreaterThan(
			0
		);
		expect(nvmrcMajor, `.nvmrc ${nvmrcMajor} не задовольняє engines.node "${engines}"`).toBe(
			enginesMajor
		);
	});
});

/**
 * Заглушка `re2js` (`src/stubs/re2js.ts`) тримається на двох фактах,
 * і обидва можуть перестати бути правдою мовчки: проєкт не робить
 * pipeline-запитів, а SDK бере з рушія лише `RE2JS.compile`.
 */
describe('заглушка re2js', () => {
	const sources = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter(
		(f) => /\.(ts|svelte)$/.test(f) && !f.endsWith('.test.ts')
	);

	it('аліас стоїть у vite.config.ts', () => {
		expect(readFileSync('vite.config.ts', 'utf8')).toContain('./src/stubs/re2js.ts');
	});

	it('проєкт не імпортує pipeline-запити Firestore', () => {
		expect(sources.length, 'джерел не знайдено — перевірка мертва').toBeGreaterThan(100);
		const users = sources.filter((f) =>
			/firestore\/pipelines/.test(readFileSync(`src/${f}`, 'utf8'))
		);
		expect(users, 'pipeline-запити потребують справжнього re2js — приберіть аліас').toEqual([]);
	});

	it('SDK не бере з re2js нічого, крім RE2JS.compile', () => {
		const dist = 'node_modules/@firebase/firestore/dist';
		const texts = readdirSync(dist)
			.filter((f) => f.endsWith('.esm.js'))
			.map((f) => readFileSync(`${dist}/${f}`, 'utf8'))
			.filter((text) => text.includes("from 're2js'"));
		expect(texts.length, 're2js більше не імпортується — заглушка зайва').toBeGreaterThan(0);

		const imports = texts.flatMap((t) =>
			[...t.matchAll(/import\s*\{([^}]*)\}\s*from 're2js'/g)].map((m) => m[1].trim())
		);
		const members = texts.flatMap((t) => [...t.matchAll(/RE2JS\.(\w+)/g)].map((m) => m[1]));
		expect([...new Set(imports)]).toEqual(['RE2JS']);
		expect([...new Set(members)]).toEqual(['compile']);
	});
});
