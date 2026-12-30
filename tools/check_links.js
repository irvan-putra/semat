#!/usr/bin/env node
// Checks the links inside the built pages, and only those: nothing here reaches the network, and
// the board's own entries point at other people's hosts, which this never fetches.
const path = require("path");

const { runLinks } = require("./lib/cli");

const root = path.join(__dirname, "..");
process.exitCode = runLinks(
  { root, outDir: path.join(root, "_site") },
  console,
);
