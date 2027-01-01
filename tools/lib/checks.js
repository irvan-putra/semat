// The two checks that read files rather than code: the board's data, and the links inside the
// pages it built. A link two entries share is a problem, and the board is not built: two files
// for one link put the same row on the page twice, and on 31 December 2026 one did, because a
// description edit created a second file and the collision repair kept both.
"use strict";

const fs = require("fs");
const path = require("path");

const { loadBoard, validate } = require("./board");
const { duplicateLinks } = require("./repair");

/**
 * @param {string} root
 */
function checkEntries(root) {
  const board = loadBoard(root);
  return {
    entries: board.entries.length,
    problems: validate(board),
    duplicates: duplicateLinks(board),
  };
}

/**
 * @param {string} dir
 * @returns {string[]} every .html file under dir
 */
function htmlFiles(dir) {
  const found = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...htmlFiles(full));
    } else if (entry.name.endsWith(".html")) {
      found.push(full);
    }
  }
  return found.sort();
}

/**
 * A link this repository is not responsible for: another host, or a mail address.
 * @param {string} value
 */
function isExternal(value) {
  return (
    value.startsWith("http://") ||
    value.startsWith("https://") ||
    value.startsWith("mailto:") ||
    value.startsWith("//")
  );
}

/**
 * The local links in one page: what it points at inside the site.
 * @param {string} html
 */
function localLinks(html) {
  const links = [];
  const pattern = /(?:href|src)="([^"]*)"/g;
  let match = pattern.exec(html);
  while (match !== null) {
    if (!isExternal(match[1])) links.push(match[1]);
    match = pattern.exec(html);
  }
  return links;
}

/**
 * Every local link in the built site resolves, and a run that found no link at all fails: a
 * check that looked at nothing is not a pass. Nothing here reaches the network. The board's own
 * entries point at other hosts, and those are the authors' links, not this repository's claims:
 * they are never fetched here, on a push or anywhere else.
 * @param {string} outDir
 */
function checkSiteLinks(outDir) {
  const problems = [];
  let checked = 0;
  const files = htmlFiles(outDir);
  for (const file of files) {
    for (const link of localLinks(fs.readFileSync(file, "utf8"))) {
      checked += 1;
      // A query string is part of the address a page loads, not part of the file's path: the
      // versioned assets carry ?v=<content hash>, and the file on disk keeps its plain name.
      const target = path.join(
        path.dirname(file),
        link.split("#")[0].split("?")[0],
      );
      if (!fs.existsSync(target)) {
        problems.push(
          `${path.relative(outDir, file)}: ${link} does not resolve`,
        );
      }
    }
  }
  if (checked === 0)
    problems.push("no local link was checked at all, which is a failure");
  return { checked, files: files.length, problems };
}

module.exports = {
  checkEntries,
  checkSiteLinks,
  htmlFiles,
  isExternal,
  localLinks,
};
