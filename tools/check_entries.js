#!/usr/bin/env node
// Says what is wrong with the board's data files. A pull request that adds an entry runs this
// before anything is built.
const path = require("path");

const { runEntries } = require("./lib/cli");

const root = path.join(__dirname, "..");
process.exitCode = runEntries(
  { root, outDir: path.join(root, "_site") },
  console,
);
