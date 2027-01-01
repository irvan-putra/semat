// Building the board: read the data, render every page, copy the two scripts and the stylesheet.
"use strict";

const fs = require("fs");
const path = require("path");

const { loadBoard, peopleOf, validate } = require("./board");
const { newFileUrl } = require("./add-entry");
const pages = require("./pages");

/**
 * Every page the board has, with the path it is written to.
 * @param {{categories: any[], people: any[], entries: any[]}} board
 * @param {string} addEntryUrl
 */
function pageFiles(board, addEntryUrl) {
  return [
    { file: "index.html", html: pages.indexPage(board, addEntryUrl) },
    {
      file: "category/index.html",
      html: pages.categoriesPage(board, addEntryUrl),
    },
    { file: "person/index.html", html: pages.peoplePage(board, addEntryUrl) },
    { file: "guide/index.html", html: pages.guidePage(board, addEntryUrl) },
    { file: "add/index.html", html: pages.addPage(board, addEntryUrl) },
    ...board.categories.map((category) => ({
      file: `category/${category.slug}/index.html`,
      html: pages.categoryPage(board, category, addEntryUrl),
    })),
    ...peopleOf(board).map((person) => ({
      file: `person/${person.handle}/index.html`,
      html: pages.personPage(board, person, addEntryUrl),
    })),
    ...board.entries.map((entry) => ({
      file: `entry/${entry.slug}/index.html`,
      html: pages.entryPage(board, entry, addEntryUrl),
    })),
  ];
}

/**
 * @param {string} from
 * @param {string} to
 */
function copyAssets(from, to) {
  fs.mkdirSync(to, { recursive: true });
  const names = fs.readdirSync(from).sort();
  for (const name of names)
    fs.copyFileSync(path.join(from, name), path.join(to, name));
  return names.length;
}

/**
 * Writes the whole site. A board with a problem in it is not published at all: the error names
 * every problem, and the checks run this before anything reaches Pages.
 * @param {{root: string, outDir: string}} paths
 */
function buildSite(paths) {
  const board = loadBoard(paths.root);
  const problems = validate(board);
  if (problems.length > 0) {
    throw new Error(
      `the board cannot be built, ${problems.length} problem(s):\n${problems.join("\n")}`,
    );
  }
  fs.rmSync(paths.outDir, { recursive: true, force: true });
  const files = pageFiles(board, newFileUrl(paths.root));
  for (const page of files) {
    const target = path.join(paths.outDir, page.file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, page.html);
  }
  const assets = copyAssets(
    path.join(paths.root, "site", "assets"),
    path.join(paths.outDir, "assets"),
  );
  return { assets, pages: files.length };
}

module.exports = { buildSite, copyAssets, pageFiles };
