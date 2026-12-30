#!/usr/bin/env node
// Builds the board into _site/. Every check runs before this in `npm run check`, and the deploy
// runs the same list.
const path = require("path");

const { runBuild } = require("./lib/cli");

const root = path.join(__dirname, "..");
process.exitCode = runBuild(
  { root, outDir: path.join(root, "_site") },
  console,
);
