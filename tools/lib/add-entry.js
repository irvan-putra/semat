// The "Add an entry" button's link: GitHub's new-file page, opened in the entries directory with
// the entry skeleton already in the box. The person edits it, presses "Propose new file", and
// that makes a branch and a pull request, so an entry still arrives for review and never lands
// on main by itself. No app install, no backend, no token in the page.
//
// Nothing here is typed by hand: the directory comes from the same place the loader reads
// entries from, the skeleton is the file in data/, and the repository is the one package.json
// names.
"use strict";

const fs = require("fs");
const path = require("path");

const { ENTRIES_DIR } = require("./board");

const TEMPLATE = path.join("data", "entry-template.json");
const BRANCH = "main";
// The name the editor proposes. It is a slug the build accepts, and the pull request template
// asks the author to name the file after the link instead.
const FILE_NAME = "new-entry.json";

/**
 * The skeleton as it is on disk, byte for byte, so the button and the checks read one thing.
 * @param {string} root
 */
function templateFor(root) {
  return fs.readFileSync(path.join(root, TEMPLATE), "utf8");
}

/**
 * The repository, as owner/name, from the address package.json records.
 * @param {string} root
 */
function repoFrom(root) {
  const pkg = JSON.parse(
    fs.readFileSync(path.join(root, "package.json"), "utf8"),
  );
  return pkg.repository.url
    .replace(/^https:\/\/github\.com\//, "")
    .replace(/\.git$/, "");
}

/**
 * The link the board's button points at.
 * @param {string} root
 */
function newFileUrl(root) {
  const filename = [ENTRIES_DIR.split(path.sep).join("/"), FILE_NAME].join("/");
  return (
    "https://github.com/" +
    repoFrom(root) +
    "/new/" +
    BRANCH +
    "?filename=" +
    encodeURIComponent(filename) +
    "&value=" +
    encodeURIComponent(templateFor(root))
  );
}

module.exports = { FILE_NAME, newFileUrl, repoFrom, templateFor };
