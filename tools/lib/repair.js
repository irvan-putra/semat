// Repairing an entry instead of refusing it.
//
// Two things can collide, and neither is worth blocking a person over:
//
// 1. A file name. Two contributors pressing the button at the same moment, or one of them sending a
//    pull request that changes a file that already exists, leaves one entry where there were two.
//    After the merge the second one's content sits in the first one's file, and the first one's
//    content is still in git. The repair puts that lost content back, byte for byte, under a name
//    of its own.
// 2. A link. Two entries naming the same URL are two entries, and neither is refused. They already
//    have two names, so nothing is renamed; the duplicate is reported for a person to look at.
//
// And one thing that is filled rather than repaired: an entry that still carries the template's
// placeholder title or description takes them from the page it links to, once, when it is added.
// Nothing a person typed is ever replaced, and a page that gives neither leaves the placeholder.
"use strict";

const fs = require("fs");
const path = require("path");

const { ENTRIES_DIR, loadBoard } = require("./board");

const MAX_STEM = 40;
const TEMPLATE = path.join("data", "entry-template.json");
const ENTITIES = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&#x27;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
};

/**
 * The readable part of a name, from a title: lowercase letters, digits and dashes.
 * @param {unknown} text
 * @param {string} fallback
 */
function slugify(text, fallback) {
  const slug = String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_STEM)
    .replace(/-+$/, "");
  return slug === "" ? fallback : slug;
}

/**
 * A name nobody has taken: the one wanted, then the same with 2, 3 and so on after it.
 * @param {string} wanted
 * @param {Set<string>} taken
 */
function freeName(wanted, taken) {
  let name = wanted;
  let counter = 2;
  while (taken.has(name)) {
    name = `${wanted}-${counter}`;
    counter += 1;
  }
  return name;
}

/**
 * The entries that name a link another entry already names, oldest first so the entry that was
 * there first is the one the others are compared with.
 * @param {{entries: any[]}} board
 */
function duplicateLinks(board) {
  const oldest = [...board.entries].sort((left, right) =>
    left.added === right.added
      ? left.slug.localeCompare(right.slug)
      : left.added.localeCompare(right.added),
  );
  const first = new Map();
  const duplicates = [];
  for (const entry of oldest) {
    if (!first.has(entry.url)) {
      first.set(entry.url, entry.slug);
      continue;
    }
    duplicates.push({
      file: `${ENTRIES_DIR}/${entry.slug}.json`,
      why: `names the same link as ${ENTRIES_DIR}/${first.get(entry.url)}.json`,
    });
  }
  return duplicates;
}

/**
 * The entries a push overwrote rather than added: their content is gone from the tree and still in
 * git, so it comes back under a free name.
 * @param {{root: string, before: string, git: (args: string[]) => string, write: boolean}} options
 */
function restoreOverwritten(options) {
  const dir = path.join(options.root, ENTRIES_DIR);
  const taken = new Set(
    fs.readdirSync(dir).map((name) => name.replace(/\.json$/, "")),
  );
  const restored = [];
  const changes = options
    .git(["diff", "--name-status", options.before, "HEAD", "--", ENTRIES_DIR])
    .split("\n");
  for (const line of changes) {
    const [status, file] = line.split("\t");
    if (status !== "M" || !file) continue;
    const previous = options.git(["show", `${options.before}:${file}`]);
    const entry = JSON.parse(previous);
    const name = freeName(slugify(entry.title, "entry"), taken);
    taken.add(name);
    if (options.write) {
      fs.writeFileSync(path.join(dir, `${name}.json`), previous);
    }
    restored.push({
      from: file,
      to: `${ENTRIES_DIR}${path.sep}${name}.json`,
      why: "was overwritten by a pull request that reused its name",
    });
  }
  return restored;
}

/**
 * What a page says about itself: its title, and the description it gives.
 * @param {string} html
 */
function parsePage(html) {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const description =
    /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i.exec(
      html,
    ) ||
    /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i.exec(
      html,
    ) ||
    /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']*)["']/i.exec(
      html,
    );
  return {
    title: title === null ? "" : clean(title[1]),
    description: description === null ? "" : clean(description[1]),
  };
}

/**
 * @param {string} text
 */
function clean(text) {
  return text
    .replace(/<[^>]*>/g, " ")
    .replace(
      /&[a-z#0-9]+;/gi,
      (entity) => ENTITIES[entity.toLowerCase()] ?? entity,
    )
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * One field, filled from the page or left as it is: a value somebody typed is never replaced, and a
 * page that gave nothing leaves the placeholder.
 * @param {string} current what the entry says now
 * @param {string} placeholder what the template says
 * @param {string} fromPage what the page said, or "" when it said nothing
 */
function filledValue(current, placeholder, fromPage) {
  if (current !== placeholder) return current;
  if (fromPage === "") return current;
  return fromPage;
}

/**
 * Fills the template's placeholders in the entries that still carry them, from the page each entry
 * links to. A title or description somebody typed is never replaced, and a page that gives nothing
 * leaves the placeholder where it was.
 * @param {{root: string, fetchPage: (url: string) => Promise<string | null>, write: boolean}} options
 */
async function fillPlaceholders(options) {
  const template = JSON.parse(
    fs.readFileSync(path.join(options.root, TEMPLATE), "utf8"),
  );
  const filled = [];
  for (const entry of loadBoard(options.root).entries) {
    const wanted =
      entry.title === template.title ||
      entry.description === template.description;
    if (!wanted) continue;
    const html = await options.fetchPage(entry.url);
    if (html === null) {
      filled.push({
        file: `${entry.slug}.json`,
        why: "the page could not be read, so the placeholders stay",
      });
      continue;
    }
    const page = parsePage(html);
    const title = filledValue(entry.title, template.title, page.title);
    const description = filledValue(
      entry.description,
      template.description,
      page.description,
    );
    if (title === entry.title && description === entry.description) {
      filled.push({
        file: `${entry.slug}.json`,
        why: "the page gave no title or description",
      });
      continue;
    }
    if (options.write) {
      const file = path.join(options.root, ENTRIES_DIR, `${entry.slug}.json`);
      const written = { ...entry };
      delete written.slug;
      written.title = title;
      written.description = description;
      fs.writeFileSync(file, `${JSON.stringify(written, null, 2)}\n`);
    }
    filled.push({
      file: `${entry.slug}.json`,
      why: "title and description taken from the page",
      wrote: true,
    });
  }
  return filled;
}

/**
 * Everything the repair pass would do. With `write`, the renames and the fills happen.
 * @param {{root: string, before?: string, git?: (args: string[]) => string, fetchPage?: Function, write?: boolean}} options
 */
async function repairNames(options) {
  const write = options.write === true;
  const renames =
    options.before === undefined
      ? []
      : restoreOverwritten({
          root: options.root,
          before: options.before,
          git: options.git,
          write,
        });
  const filled = await fillPlaceholders({
    root: options.root,
    fetchPage: options.fetchPage,
    write,
  });
  return {
    duplicates: duplicateLinks(loadBoard(options.root)),
    filled,
    renames,
  };
}

module.exports = {
  duplicateLinks,
  filledValue,
  fillPlaceholders,
  freeName,
  parsePage,
  repairNames,
  restoreOverwritten,
  slugify,
};
