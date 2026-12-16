/**
 * ESLint 10 flat config (D-026).
 *
 * Rebuilds what `eslint-config-next/core-web-vitals` + `/typescript` enable,
 * from plugins that officially support ESLint 10. eslint-config-next@16.5.1
 * bundles eslint-plugin-react, -jsx-a11y and -import, whose latest stable
 * releases only declare ESLint ≤9 as a peer. Using `@next/eslint-plugin-next`
 * directly is the setup documented in the bundled Next docs
 * (app/api-reference/config/eslint.md, "Using the plugin directly").
 *
 *   eslint-config-next part            → replacement
 *   @next/next core-web-vitals rules   → @next/eslint-plugin-next (same package)
 *   react-hooks recommended            → eslint-plugin-react-hooks (same package)
 *   typescript-eslint recommended      → typescript-eslint (same package)
 *   eslint-plugin-react recommended    → @eslint-react/eslint-plugin recommended-typescript
 *   6 jsx-a11y rules                   → eslint-plugin-jsx-a11y-x (ESLint Community fork, same rule names)
 *   import/no-anonymous-default-export → eslint-plugin-import-x (same rule)
 */
import { defineConfig, globalIgnores } from "eslint/config";
import nextPlugin from "@next/eslint-plugin-next";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";
import eslintReact from "@eslint-react/eslint-plugin";
import jsxA11y from "eslint-plugin-jsx-a11y-x";
import importX from "eslint-plugin-import-x";

const eslintReactRules = eslintReact.configs["recommended-typescript"].rules;
const hookDuplicatesOff = Object.fromEntries(
  Object.keys(reactHooks.configs.recommended.rules)
    .map((name) => `@eslint-react/${name.replace("react-hooks/", "")}`)
    .filter((name) => name in eslintReactRules)
    .map((name) => [name, "off"]),
);

export default defineConfig([
  globalIgnores([".next/**", ".next-e2e/**", ".next-accounts/**", "out/**", "build/**", "next-env.d.ts"]),

  ...tseslint.configs.recommended,

  {
    name: "worthacent/react-next",
    files: ["**/*.{js,jsx,mjs,ts,tsx,mts,cts}"],
    extends: [eslintReact.configs["recommended-typescript"]],
    plugins: {
      "@next/next": nextPlugin,
      "react-hooks": reactHooks,
      "jsx-a11y": jsxA11y,
      "import-x": importX,
    },
    rules: {
      ...nextPlugin.configs["core-web-vitals"].rules,
      ...reactHooks.configs.recommended.rules,
      // Hook rules come only from the official eslint-plugin-react-hooks (as in
      // eslint-config-next). Turn off @eslint-react's same-named copies so each
      // problem is reported once.
      ...hookDuplicatesOff,

      // Same options as eslint-config-next 16.5.1.
      "jsx-a11y/alt-text": ["warn", { elements: ["img"], img: ["Image"] }],
      "jsx-a11y/aria-props": "warn",
      "jsx-a11y/aria-proptypes": "warn",
      "jsx-a11y/aria-unsupported-elements": "warn",
      "jsx-a11y/role-has-required-aria-props": "warn",
      "jsx-a11y/role-supports-aria-props": "warn",

      "import-x/no-anonymous-default-export": "warn",

      // eslint-config-next/typescript overrides.
      "@typescript-eslint/no-unused-vars": "warn",
      "@typescript-eslint/no-unused-expressions": "warn",
    },
  },
]);
