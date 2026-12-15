import { defineConfig, devices } from "@playwright/test";

const BASE_URL: string = "http://127.0.0.1:4173";

export default defineConfig({
	testDir: "./tests/browser",
	testMatch: "**/*.spec.ts",
	fullyParallel: false,
	forbidOnly: Boolean(process.env.CI),
	retries: 0,
	workers: 1,
	timeout: 30000,
	reporter: [["list"], ["html", { open: "never" }]],
	use: {
		baseURL: BASE_URL,
		headless: true,
		trace: "retain-on-failure",
		screenshot: "only-on-failure"
	},
	projects: [
		{
			name: "chromium",
			use: { ...devices["Desktop Chrome"] }
		},
		{
			name: "firefox",
			use: { ...devices["Desktop Firefox"] }
		},
		{
			name: "webkit",
			use: { ...devices["Desktop Safari"] }
		}
	],
	webServer: {
		command: "npm run dev -- --host 127.0.0.1 --port 4173 --strictPort",
		url: `${BASE_URL}/tests/browser/fixtures/index.html`,
		reuseExistingServer: false,
		timeout: 30000
	}
});
