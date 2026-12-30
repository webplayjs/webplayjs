import { fileURLToPath, URL } from "node:url";
import dts from "unplugin-dts/vite";
import { defineConfig } from "vitest/config";

export default defineConfig({
	plugins: [
		dts({
			include: ["src/**/*.ts"],
			entryRoot: "src",
			outDirs: ["dist", { dir: "dist", moduleFormat: "cjs" }],
			bundleTypes: true
		})
	],
	resolve: {
		alias: {
			"@": fileURLToPath(new URL("./src", import.meta.url))
		}
	},
	build: {
		target: "es2022",
		outDir: "dist",
		emptyOutDir: true,
		sourcemap: true,
		rolldownOptions: {
			experimental: {
				attachDebugInfo: "none"
			}
		},
		lib: {
			entry: fileURLToPath(new URL("./src/index.ts", import.meta.url)),
			name: "WebPlayJS",
			formats: ["es", "umd"],
			fileName: "webplayjs"
		}
	},
	test: {
		environment: "node",
		globals: false,
		include: ["tests/**/*.test.ts"],
		coverage: {
			provider: "v8",
			reportsDirectory: "./coverage",
			reporter: ["text", "html", "lcov"],
			include: ["src/**/*.ts"],
			exclude: ["src/**/*.d.ts"],
			thresholds: {
				statements: 80,
				branches: 80,
				functions: 80,
				lines: 80
			}
		}
	}
});
