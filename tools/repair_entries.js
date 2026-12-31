#!/usr/bin/env node
// The repair pass that runs after a merge on main, and never on a pull request:
//
//   node tools/repair_entries.js --before <sha> --write
//
// It gives an entry that overwrote another one a name of its own, and fills the template's
// placeholders from the page the entry links to. It edits no text a person wrote. The workflow is
// what commits the result.
//
// Repairing after the merge is the safe point: a workflow that wrote to a contributor's pull
// request branch would need pull_request_target, which this family's repositories do not use,
// because it hands a fork's code a token that can write. After the merge there is no fork branch to
// write to and no elevated token involved.
"use strict";

const { execFileSync } = require("node:child_process");
const path = require("path");

const { FETCH_LIMIT, repairNames } = require("./lib/repair");

const ZERO = "0".repeat(40);
const TIMEOUT_MS = 5000;
const AGENT = "semat link board (+https://github.com/irvan-putra/semat)";

/**
 * @param {string[]} args
 */
function git(args) {
  return execFileSync("git", args, { encoding: "utf8" });
}

/**
 * One page, once. Best effort: a page that times out, refuses the request or answers with an error
 * is null, and the entry keeps its placeholder.
 * @param {string} url
 */
async function fetchPage(url) {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "user-agent": AGENT },
    });
    return response.ok ? await response.text() : null;
  } catch {
    return null;
  }
}

/**
 * @param {{argv: string[], root: string, out: {log: Function}, git: Function, fetchPage: Function}} options
 */
async function main(options) {
  const write = options.argv.includes("--write");
  const at = options.argv.indexOf("--before");
  const before = at === -1 ? undefined : options.argv[at + 1];
  const repaired = await repairNames({
    root: options.root,
    before: before === undefined || before === ZERO ? undefined : before,
    git: options.git,
    fetchPage: options.fetchPage,
    write,
    today: new Date().toISOString().slice(0, 10),
  });
  for (const rename of repaired.renames) {
    options.out.log(
      rename.to === null
        ? `${rename.from}: ${rename.why}`
        : `${rename.from} -> ${rename.to}: ${rename.why}`,
    );
  }
  for (const fill of repaired.filled) {
    options.out.log(`${fill.file}: ${fill.why}`);
  }
  if (repaired.left > 0) {
    options.out.log(
      `${repaired.left} entr${repaired.left === 1 ? "y" : "ies"} left for the next run: one run reads ${FETCH_LIMIT} pages at most`,
    );
  }
  for (const duplicate of repaired.duplicates) {
    options.out.log(
      `${duplicate.file}: ${duplicate.why}, and the board will not build until one of them goes`,
    );
  }
  const changes =
    repaired.renames.length +
    repaired.filled.filter((fill) => fill.wrote === true).length;
  options.out.log(
    `${changes} change(s)${write ? "" : " (nothing written: pass --write)"}, ` +
      `${repaired.duplicates.length} duplicate link(s)`,
  );
  return changes;
}

module.exports = { fetchPage, git, main };

if (require.main === module) {
  main({
    argv: process.argv.slice(2),
    root: path.join(__dirname, ".."),
    out: console,
    git,
    fetchPage,
  });
}
