// Lint for the build scripts and the one script the page loads. Checks only; nothing here
// changes the board.
const js = require("@eslint/js"),
  globals = require("globals");

// The rules that stop a failure going quiet, shared by both blocks below.
const failuresSurface = {
  "no-empty": ["error", { allowEmptyCatch: false }],
  "no-useless-catch": "error",
  "no-throw-literal": "error",
  "no-empty-function": "error",
};

module.exports = [
  { ignores: [".tools/**", "_site/**", "coverage/**", "node_modules/**"] },
  {
    files: ["site/**/*.js"],
    languageOptions: {
      sourceType: "script",
      ecmaVersion: 2022,
      globals: { ...globals.browser, module: "writable" },
    },
    rules: { ...js.configs.recommended.rules, ...failuresSurface },
  },
  {
    files: ["tools/**/*.js", "eslint.config.js"],
    languageOptions: {
      sourceType: "commonjs",
      ecmaVersion: 2022,
      globals: { ...globals.node },
    },
    rules: { ...js.configs.recommended.rules, ...failuresSurface },
  },
];
