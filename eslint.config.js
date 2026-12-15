import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import prettier from "eslint-config-prettier";
import simpleImportSort from "eslint-plugin-simple-import-sort";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig(
	globalIgnores(["dist/**", "coverage/**", ".husky/**"]),

	{
		files: ["**/*.{js,mjs,cjs}"],
		extends: [js.configs.recommended],
		languageOptions: {
			globals: globals.node
		}
	},

	{
		files: ["src/**/*.ts", "tests/**/*.ts", "vite.config.ts", "playwright.config.ts"],
		extends: [js.configs.recommended, tseslint.configs.recommendedTypeChecked],
		languageOptions: {
			parserOptions: {
				projectService: true,
				tsconfigRootDir: import.meta.dirname
			}
		},
		plugins: {
			"simple-import-sort": simpleImportSort
		}
	},

	prettier,

	{
		files: ["**/*.{js,mjs,cjs,ts}"],
		rules: {
			curly: ["error", "all"],
			eqeqeq: ["error", "always"],
			"no-var": "error",
			"prefer-const": "error",
			"no-nested-ternary": "error"
		}
	},

	{
		files: ["src/**/*.ts", "tests/**/*.ts"],
		languageOptions: {
			globals: globals.browser
		},
		rules: {
			"@typescript-eslint/no-explicit-any": "error",
			"@typescript-eslint/no-inferrable-types": "off",

			"@typescript-eslint/typedef": [
				"error",
				{
					variableDeclaration: true,
					memberVariableDeclaration: true,
					propertyDeclaration: true,
					variableDeclarationIgnoreFunction: true
				}
			],

			"@typescript-eslint/explicit-function-return-type": [
				"error",
				{
					allowExpressions: true
				}
			],

			"@typescript-eslint/explicit-member-accessibility": [
				"error",
				{
					accessibility: "explicit"
				}
			],

			"@typescript-eslint/consistent-type-definitions": ["error", "interface"],

			"@typescript-eslint/consistent-type-imports": [
				"error",
				{
					prefer: "type-imports",
					fixStyle: "inline-type-imports"
				}
			],

			"@typescript-eslint/no-import-type-side-effects": "error",
			"@typescript-eslint/prefer-readonly": "error",
			"@typescript-eslint/no-unnecessary-type-assertion": "error",

			"@typescript-eslint/naming-convention": [
				"error",
				{
					selector: "variable",
					format: ["camelCase"]
				},
				{
					selector: "variable",
					modifiers: ["global", "const"],
					format: ["UPPER_CASE"]
				},
				{
					selector: "variable",
					types: ["function"],
					format: ["camelCase"]
				},
				{
					selector: ["function", "parameter", "classMethod", "classProperty", "accessor"],
					format: ["camelCase"],
					leadingUnderscore: "forbid"
				},
				{
					selector: "typeLike",
					format: ["PascalCase"]
				},
				{
					selector: "enumMember",
					format: ["PascalCase"]
				}
			],

			"@typescript-eslint/member-ordering": [
				"error",
				{
					classes: [
						[
							"public-field",
							"public-constructor",
							"public-method",
							"public-get",
							"public-set",
							"public-accessor"
						],
						[
							"protected-field",
							"protected-constructor",
							"protected-method",
							"protected-get",
							"protected-set",
							"protected-accessor"
						],
						[
							"private-field",
							"private-constructor",
							"private-method",
							"private-get",
							"private-set",
							"private-accessor"
						]
					]
				}
			],

			"func-style": ["warn", "expression"],

			"simple-import-sort/imports": [
				"error",
				{
					groups: [["^\\u0000"], ["^node:", "^@?\\w"], ["^@/"], ["^\\."]]
				}
			],

			"simple-import-sort/exports": "error"
		}
	},

	{
		files: ["src/**/*.ts"],
		rules: {
			"no-magic-numbers": "off",

			"@typescript-eslint/no-magic-numbers": [
				"error",
				{
					ignoreEnums: true,
					ignoreNumericLiteralTypes: true,
					ignoreTypeIndexes: true,
					ignoreReadonlyClassProperties: true
				}
			],

			"no-restricted-syntax": [
				"error",
				{
					selector: "ExportDefaultDeclaration",
					message: "Use named exports instead of default exports."
				},
				{
					selector: "PrivateIdentifier",
					message: "Use TypeScript private access modifiers instead of private identifiers."
				}
			]
		}
	}
);
