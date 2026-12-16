import { defineConfig } from "vite-plus";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  fmt: {
    printWidth: 80,
    sortPackageJson: false,
    ignorePatterns: ["dist/**", "components/ui/**"],
  },
  lint: {
    options: { typeAware: true, typeCheck: true },
    ignorePatterns: ["dist/**", "components/ui/**", "scripts/stage-assets.mjs"],
    rules: {
      "typescript/ban-ts-comment": "error",
      "typescript/no-explicit-any": "error",
      "typescript/no-unsafe-argument": "error",
      "typescript/no-unsafe-assignment": "error",
      "typescript/no-unsafe-call": "error",
      "typescript/no-unsafe-member-access": "error",
      "typescript/no-unsafe-return": "error",
      "typescript/no-unsafe-type-assertion": "error",
    },
    overrides: [
      {
        // Browser bundle code: never import Node built-ins
        files: ["app.tsx", "components/**/*.ts", "components/**/*.tsx"],
        rules: {
          "import/no-nodejs-modules": "error",
        },
      },
    ],
  },
  test: {
    globalSetup: ["@get-bb/plugin-sdk/testing/vitest-global-setup"],
    silent: "passed-only",
    name: "bb-plugin-environment-modal-vm",
    include: ["**/*.test.ts", "**/*.test.tsx"],
    exclude: ["dist/**", "node_modules/**"],
  },
});
