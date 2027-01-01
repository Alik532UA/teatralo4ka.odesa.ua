import { defineConfig, devices } from '@playwright/test';

const PORT = 5197;

export default defineConfig({
	testDir: 'e2e/ratings',
	fullyParallel: false,
	workers: 1,
	forbidOnly: !!process.env.CI,
	retries: 0,
	expect: { timeout: 15_000 },
	reporter: [['list']],
	use: {
		baseURL: `http://localhost:${PORT}`,
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure'
	},
	projects: [
		{
			name: 'chromium',
			use: { ...devices['Desktop Chrome'], locale: 'uk-UA' }
		},
		{
			name: 'mobile-375',
			use: {
				...devices['Pixel 7'],
				viewport: { width: 375, height: 812 },
				locale: 'uk-UA'
			}
		}
	],
	webServer: {
		command: `npm run preview -- --port ${PORT} --strictPort`,
		url: `http://localhost:${PORT}`,
		reuseExistingServer: false,
		timeout: 120_000
	}
});
