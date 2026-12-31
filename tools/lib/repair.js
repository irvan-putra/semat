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
// And the things that are filled rather than repaired: an entry that still carries the template's
// placeholder title or description takes them from the page it links to, and the card's preview
// image and icon come from that same read. Once, when the entry lands: the date it was read is
// written into the entry, so no page is read a second time. Nothing a person typed is ever
// replaced, and a page that gives none of it leaves the entry plain.
"use strict";

const fs = require("fs");
const path = require("path");

const { ENTRIES_DIR, loadBoard, withoutNotes } = require("./board");

const MAX_STEM = 40;
// How many pages one run reads. A merge should not turn into a burst of requests to other
// people's sites: the entries that have waited longest are read first, and the rest wait for the
// next run, which keeps one fetch per entry and no more than a handful at a time.
const FETCH_LIMIT = 5;
// Read off the board, never written into an entry file.
const LOADER_ONLY = ["added", "fileSlug", "slug"];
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
 * Oldest first, then by slug so the order never depends on the file system.
 * @param {any} left
 * @param {any} right
 */
function byOldest(left, right) {
  return left.added === right.added
    ? left.slug.localeCompare(right.slug)
    : left.added.localeCompare(right.added);
}

/**
 * The entries that name a link another entry already names, oldest first so the entry that was
 * there first is the one the others are compared with.
 * @param {{entries: any[]}} board
 */
function duplicateLinks(board) {
  const oldest = [...board.entries].sort(byOldest);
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
  // A link the board already carries is not restored: two files for one link put the same row on
  // the page twice, and since #14 the board is not built at all while they do. This is the door
  // the duplicate came through on 31 December 2026.
  const present = new Set(loadBoard(options.root).entries.map((e) => e.url));
  const restored = [];
  const changes = options
    .git(["diff", "--name-status", options.before, "HEAD", "--", ENTRIES_DIR])
    .split("\n");
  for (const line of changes) {
    const [status, file] = line.split("\t");
    if (status !== "M" || !file) continue;
    const previous = options.git(["show", `${options.before}:${file}`]);
    const entry = JSON.parse(previous);
    if (present.has(entry.url)) {
      restored.push({
        from: file,
        to: null,
        why: "names a link the board already has, so it was not restored",
      });
      continue;
    }
    present.add(entry.url);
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
 * An address as the page gives it, made absolute against the page's own address. A value that
 * cannot be made absolute, or that is not https, is dropped rather than guessed at: the board is
 * served over https, and an http image would be blocked by the browser anyway.
 * @param {string} value
 * @param {string} [pageUrl]
 */
function absolute(value, pageUrl) {
  const trimmed = value.trim();
  if (trimmed === "") return "";
  try {
    const resolved = new URL(trimmed, pageUrl);
    return resolved.protocol === "https:" ? resolved.href : "";
  } catch {
    return "";
  }
}

/**
 * The meta tags a page carries, by name or by property, lowercased so a page that writes
 * `og:image` in either case is read the same way.
 * @param {string} html
 */
function metaValues(html) {
  const values = {};
  const pattern = /<meta[^>]+>/gi;
  let tag = pattern.exec(html);
  while (tag !== null) {
    const key = /(?:name|property)=["']([^"']+)["']/i.exec(tag[0]);
    const content = /content=["']([^"']*)["']/i.exec(tag[0]);
    if (key !== null && content !== null) {
      values[key[1].toLowerCase()] = content[1];
    }
    tag = pattern.exec(html);
  }
  return values;
}

/**
 * What a page says about itself: its title, the description it gives, its preview image and its
 * icon. The last two are resolved against the page's own address, so a relative path means what it
 * means on that page.
 * @param {string} html
 * @param {string} [pageUrl]
 */
function parsePage(html, pageUrl) {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const meta = metaValues(html);
  const icon = /<link[^>]+rel=["'][^"']*icon[^"']*["'][^>]*>/i.exec(html);
  const iconHref =
    icon === null ? null : /href=["']([^"']*)["']/i.exec(icon[0]);
  const description = meta.description ?? meta["og:description"] ?? "";
  const image = meta["og:image"] ?? meta["twitter:image"] ?? "";
  return {
    title: title === null ? "" : clean(title[1]),
    description: clean(description),
    image: absolute(image, pageUrl),
    favicon: iconHref === null ? "" : absolute(iconHref[1], pageUrl),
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
 * What one page gave, taken into the entry it links to: the title and the description it still
 * carries as the template's placeholder, and the image and the icon it has none of yet. Nothing a
 * person typed is replaced. The date the page was read goes into the entry, so no page is read
 * twice, and a page that gave nothing is not read again either.
 * @param {{root: string, fetchPage: (url: string) => Promise<string | null>, write: boolean, today?: string, limit?: number}} options
 */
async function fillFromPage(options) {
  const template = JSON.parse(
    withoutNotes(fs.readFileSync(path.join(options.root, TEMPLATE), "utf8")),
  );
  const today =
    options.today === undefined
      ? new Date().toISOString().slice(0, 10)
      : options.today;
  const limit = options.limit === undefined ? FETCH_LIMIT : options.limit;
  const waiting = loadBoard(options.root)
    .entries.filter((entry) => entry.fetched === undefined)
    .sort(byOldest);
  const filled = [];
  for (const entry of waiting.slice(0, limit)) {
    const html = await options.fetchPage(entry.url);
    if (html === null) {
      filled.push({
        file: `${entry.slug}.json`,
        why: "the page could not be read, so it is tried again next time",
      });
      continue;
    }
    const page = parsePage(html, entry.url);
    const written = { ...entry };
    // The file carries the entry, not what the loader worked out about it: the name of the file it
    // was read from, the slug the page is served under, and the date git says it was added. Writing
    // those back puts a stale copy of a derived value in the entry, and a typed date is ignored by
    // the build anyway (31 December 2026).
    for (const key of LOADER_ONLY) delete written[key];
    const took = [];
    // A title that is the entry's own link is the submission's stand-in for a page that could not
    // be read on the day, so a page that now gives a title replaces it. Nothing a person typed is
    // replaced, and the template's placeholder is the other way a title can be nobody's words.
    const standIn = entry.title === template.title || entry.title === entry.url;
    if (standIn && page.title !== "") {
      written.title = page.title;
      took.push("title");
    }
    if (entry.description === template.description && page.description !== "") {
      written.description = page.description;
      took.push("description");
    }
    if (entry.image === undefined && page.image !== "") {
      written.image = page.image;
      took.push("image");
    }
    if (entry.favicon === undefined && page.favicon !== "") {
      written.favicon = page.favicon;
      took.push("favicon");
    }
    written.fetched = today;
    if (options.write) {
      fs.writeFileSync(
        path.join(options.root, ENTRIES_DIR, `${entry.slug}.json`),
        `${JSON.stringify(written, null, 2)}\n`,
      );
    }
    filled.push({
      file: `${entry.slug}.json`,
      why:
        took.length === 0
          ? "nothing taken: the page gave nothing the entry did not already have"
          : `${took.join(", ")} taken from the page`,
      ...(options.write === true ? { wrote: true } : {}),
    });
  }
  return {
    filled,
    left: waiting.length - limit < 0 ? 0 : waiting.length - limit,
  };
}

/**
 * Everything the repair pass would do. With `write`, the renames and the fills happen.
 * @param {{root: string, before?: string, git?: (args: string[]) => string, fetchPage?: Function, write?: boolean, today?: string}} options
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
  const { filled, left } = await fillFromPage({
    root: options.root,
    fetchPage: options.fetchPage,
    write,
    today: options.today,
    limit: options.limit,
  });
  return {
    duplicates: duplicateLinks(loadBoard(options.root)),
    filled,
    left,
    renames,
  };
}

module.exports = {
  absolute,
  byOldest,
  FETCH_LIMIT,
  duplicateLinks,
  fillFromPage,
  freeName,
  parsePage,
  repairNames,
  restoreOverwritten,
  slugify,
};
