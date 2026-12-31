// What the three commands do, with the paths and the output handed in, so the tests can run them
// on a fixture. The files in tools/ are the two lines that call these on this checkout.
"use strict";

const { checkEntries, checkSiteLinks } = require("./checks");
const { buildSite } = require("./site");

/**
 * @param {{root: string, outDir: string}} paths
 * @param {{log: Function, error: Function}} out
 */
function runEntries(paths, out) {
  const result = checkEntries(paths.root);
  for (const problem of result.problems) out.error(problem);
  // The duplicates are already problems above, and the board is not built while one is there:
  // printing them again as a note would read as a second, gentler answer.

  out.log(
    `entries: ${result.entries} files, ${result.problems.length} problem(s)`,
  );
  return result.problems.length === 0 ? 0 : 1;
}

/**
 * @param {{root: string, outDir: string}} paths
 * @param {{log: Function}} out
 */
function runBuild(paths, out) {
  const result = buildSite(paths);
  out.log(`build: ${result.pages} pages and ${result.assets} assets in _site/`);
  return 0;
}

/**
 * @param {{root: string, outDir: string}} paths
 * @param {{log: Function, error: Function}} out
 */
function runLinks(paths, out) {
  const result = checkSiteLinks(paths.outDir);
  for (const problem of result.problems) out.error(problem);
  out.log(
    `links: ${result.checked} local links in ${result.files} pages, ${result.problems.length} problem(s)`,
  );
  return result.problems.length === 0 ? 0 : 1;
}

module.exports = { runBuild, runEntries, runLinks };
