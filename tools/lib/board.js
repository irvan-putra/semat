// Reading the board and saying what is wrong with it.
//
// The board is data, not code: one JSON file per entry under data/entries/, one per person
// under data/people/, and the categories in one file. An entry arrives as a pull request that
// adds its file, so the review is the approval, and this module is what a reviewer's checks and
// the build both read. Every rule here prints a line naming the file and the field, because a
// pull request's author needs to know which file to fix.
"use strict";

const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const ENTRY_KEYS = [
  "added",
  "category",
  "description",
  "favicon",
  "fetched",
  // Who found the link, when that is not the person credited with it: Yoga found the SEBoK guide
  // and the SWEBOK page, and neither is his work (Irvan, 1 January 2027).
  "found",
  // Written by the loader, never by an author: the name of the file the entry was read from.
  "fileSlug",
  "image",
  "pinned",
  "slug",
  "title",
  "uploader",
  "url",
];
// A description is not required: the submission form does not ask for one, and the board reads it
// from the page instead. An entry whose page gives none has no description, and that is a row
// without a line rather than a missing field.
const ENTRY_REQUIRED = ["category", "title", "uploader", "url"];
const PERSON_KEYS = [
  "bio",
  "github",
  "handle",
  "linkedin",
  "links",
  "name",
  "youtube",
];
// A person file is optional for the bio and the links: the handle is the name until someone
// writes a better one, and the GitHub link is built from the handle (Irvan, 1 January 2027).
const PERSON_REQUIRED = ["name"];
const CATEGORY_KEYS = ["description", "name", "slug"];
const MERGE_KEYS = ["a", "b", "by", "date", "id", "status"];
const MERGE_REQUIRED = ["a", "b", "by", "date", "id"];
const MERGE_STATES = ["active", "archived"];

const ENTRIES_DIR = path.join("data", "entries");
const PEOPLE_DIR = path.join("data", "people");
const MERGES_FILE = path.join("data", "merges.json");

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// A GitHub handle as GitHub writes it: letters, digits and single hyphens, never at either end,
// 39 characters at most. The format only: whether the account exists is not this board's call and
// would be a network request inside a check.
const GITHUB_HANDLE = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The text of a file with any trailing "// ..." note taken off each line. JSON has no comments,
 * and a template that names the other categories on the category line is worth more than a
 * comment-free file; so the loader reads the note and the parser never sees it. A "//" inside a
 * string is text, not a note, and is left alone.
 * @param {string} text
 */
function withoutNotes(text) {
  return String(text)
    .split("\n")
    .map((line) => {
      let inString = false;
      let escaped = false;
      for (let at = 0; at < line.length; at += 1) {
        const character = line[at];
        if (escaped) {
          escaped = false;
        } else if (character === "\\") {
          escaped = true;
        } else if (character === '"') {
          inString = !inString;
        } else if (!inString && character === "/" && line[at + 1] === "/") {
          return line.slice(0, at);
        }
      }
      return line;
    })
    .join("\n");
}

/** @param {string} file */
function readJson(file) {
  return JSON.parse(withoutNotes(fs.readFileSync(file, "utf8")));
}

/**
 * The date the entry was added, from the commit that added its file. The oldest commit that
 * touches the file is the fallback, and a clone without the history answers nothing rather than a
 * wrong date: the check says so by name.
 * @param {string} root
 * @param {string} file path from the root, as git wants it
 */
function addedDate(root, file) {
  let said = "";
  try {
    said = execFileSync(
      "git",
      [
        "-C",
        root,
        "log",
        "--diff-filter=A",
        "--follow",
        "--format=%as %H",
        "--",
        file,
      ],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    );
  } catch {
    return undefined;
  }
  // The commit that added the file, and nothing else: in a short history the oldest commit is
  // the boundary of the clone rather than the adding commit, so a date taken from it would be
  // wrong instead of absent.
  const found = said.split("\n").filter((line) => line.trim() !== "");
  if (found.length === 0) return undefined;
  const [date, commit] = found[found.length - 1].trim().split(" ");
  // A shallow clone reports its own boundary commit as the commit that added every file in it.
  // That is the clone's date, not the entry's, so the date is unknown rather than wrong.
  if (shallowBoundary(root).includes(commit)) return undefined;
  return date;
}

/**
 * The commits a shallow clone was cut at, from git's own record of them. Empty in a full clone,
 * which is every checkout the board is published from.
 * @param {string} root
 */
function shallowBoundary(root) {
  const record = path.join(root, ".git", "shallow");
  if (!fs.existsSync(record)) return [];
  return fs
    .readFileSync(record, "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
}

/** @param {string} dir */
function jsonFiles(dir) {
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort();
}

/**
 * The merges, as one list. A board that has never merged anything has no file, and that is not a
 * problem: the file is where a merge is recorded, not a thing every checkout has to carry.
 * @param {string} root
 */
function readMerges(root) {
  const file = path.join(root, MERGES_FILE);
  if (!fs.existsSync(file)) return [];
  return readJson(file);
}

/**
 * Every file of the board, with the slug or handle taken from its name.
 * @param {string} root
 */
function loadBoard(root) {
  const peopleDir = path.join(root, PEOPLE_DIR);
  const entriesDir = path.join(root, ENTRIES_DIR);
  return {
    categories: readJson(path.join(root, "data", "categories.json")),
    merges: readMerges(root),
    people: jsonFiles(peopleDir).map((name) => ({
      handle: path.basename(name, ".json"),
      ...readJson(path.join(peopleDir, name)),
    })),
    entries: jsonFiles(entriesDir).map((name) => {
      const file = readJson(path.join(entriesDir, name));
      // The commit that added the file is the date. A file's own "added" is read only when the
      // history cannot answer at all, which is a tree without it rather than the published board.
      const added =
        addedDate(root, path.join(ENTRIES_DIR, name)) ??
        (file.added === undefined ? undefined : file.added);
      return {
        slug: path.basename(name, ".json"),
        ...file,
        added,
        // The file name, kept after the spread so a file cannot claim a slug of its own: the
        // entry's page is at its file's name, and a second file for the same link is how the
        // board came to show one link twice.
        fileSlug: path.basename(name, ".json"),
      };
    }),
  };
}

/**
 * A link the board will send a reader to: https, and a host with a dot in it.
 * @param {unknown} value
 */
function isHttpsUrl(value) {
  if (typeof value !== "string" || !value.startsWith("https://")) return false;
  try {
    return new URL(value).hostname.includes(".");
  } catch {
    return false;
  }
}

/**
 * @param {unknown} value
 * @param {number} max
 */
function isText(value, max) {
  return (
    typeof value === "string" && value.trim().length > 0 && value.length <= max
  );
}

/** @param {unknown} value */
function isDate(value) {
  if (typeof value !== "string" || !DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

/**
 * @param {Record<string, unknown>} object
 * @param {string[]} allowed
 * @param {string} label
 * @param {string[]} problems
 */
function checkKeys(object, allowed, label, problems) {
  for (const key of Object.keys(object)) {
    if (!allowed.includes(key))
      problems.push(`${label}: "${key}" is not a field here`);
  }
}

/**
 * @param {Record<string, unknown>} object
 * @param {string[]} required
 * @param {string} label
 * @param {string[]} problems
 */
function checkRequired(object, required, label, problems) {
  for (const key of required) {
    if (object[key] === undefined)
      problems.push(`${label}: "${key}" is required`);
  }
}

/**
 * @param {unknown[]} categories
 * @param {string[]} problems
 */
function checkCategories(categories, problems) {
  const seen = [];
  for (const category of categories) {
    const label = `data/categories.json: ${category.slug}`;
    checkKeys(category, CATEGORY_KEYS, label, problems);
    checkRequired(category, CATEGORY_KEYS, label, problems);
    if (!SLUG.test(String(category.slug))) {
      problems.push(
        `${label}: the slug is lowercase letters, digits and dashes`,
      );
    }
    if (seen.includes(category.slug))
      problems.push(`${label}: this slug is used twice`);
    seen.push(category.slug);
    if (!isText(category.name, 40))
      problems.push(`${label}: the name is 1 to 40 characters`);
    if (!isText(category.description, 160)) {
      problems.push(`${label}: the description is 1 to 160 characters`);
    }
  }
}

/**
 * @param {any[]} people
 * @param {string[]} problems
 */
function checkPeople(people, problems) {
  const seen = [];
  for (const person of people) {
    const label = `data/people/${person.handle}.json`;
    checkKeys(person, PERSON_KEYS, label, problems);
    checkRequired(person, PERSON_REQUIRED, label, problems);
    if (!SLUG.test(String(person.handle))) {
      problems.push(
        `${label}: the file name is lowercase letters, digits and dashes`,
      );
    }
    if (seen.includes(person.handle))
      problems.push(`${label}: this handle is used twice`);
    seen.push(person.handle);
    if (!isText(person.name, 60))
      problems.push(`${label}: the name is 1 to 60 characters`);
    if (
      person.github !== undefined &&
      !GITHUB_HANDLE.test(String(person.github))
    )
      problems.push(
        `${label}: the github handle is letters, digits and single hyphens, 39 at most`,
      );
    // A person may be known by a LinkedIn profile and no GitHub, by a GitHub and no LinkedIn, or
    // by both: neither is required, and the page lists whichever the file names (Irvan, 1 January
    // 2027). The address is the profile's own, not a share link with tracking parameters on it.
    if (person.linkedin !== undefined) {
      const linkedin = String(person.linkedin);
      let host = "";
      try {
        host = new URL(linkedin).hostname.toLowerCase();
      } catch {
        host = "";
      }
      if (!isHttpsUrl(linkedin) || !/(^|\.)linkedin\.com$/.test(host))
        problems.push(
          `${label}: the linkedin address is an https address on linkedin.com`,
        );
    }
    // A person may also be known by a YouTube channel, the same way as a LinkedIn profile: optional,
    // named by the channel's own address, and drawn with the other links (Irvan, 1 January 2027).
    if (person.youtube !== undefined) {
      const youtube = String(person.youtube);
      let host = "";
      try {
        host = new URL(youtube).hostname.toLowerCase();
      } catch {
        host = "";
      }
      if (!isHttpsUrl(youtube) || !/(^|\.)(youtube\.com|youtu\.be)$/.test(host))
        problems.push(
          `${label}: the youtube address is an https address on youtube.com`,
        );
    }
    if (person.bio !== undefined && !isText(person.bio, 200))
      problems.push(`${label}: the bio is 1 to 200 characters`);
    if (person.links !== undefined) {
      for (const [name, url] of Object.entries(person.links)) {
        if (!isText(name, 30))
          problems.push(`${label}: a link label is 1 to 30 characters`);
        if (!isHttpsUrl(url))
          problems.push(`${label}: the link "${name}" is not an https address`);
      }
      // One person is one handle. A profile keyed "irvan" whose GitHub link is
      // github.com/irvan-putra is the same person written twice, and the people page then lists
      // them twice: once from the profile and once from the entries the workflow wrote with the
      // login. The file name is the handle, so a link to a different one is a problem to fix here
      // rather than two rows to explain later (Irvan, 31 December 2026).
      const github = person.links && person.links.GitHub;
      if (typeof github === "string") {
        const named = github.replace(/\/+$/, "").split("/").pop();
        if (
          named &&
          named.toLowerCase() !== String(person.handle).toLowerCase()
        ) {
          problems.push(
            `${label}: the GitHub link names "${named}", so this profile belongs to that handle rather than "${person.handle}"`,
          );
        }
      }
    }
  }
}

/**
 * A merge names two entries that exist, once, and says who recorded it and when. What it does not
 * name is a head or a name: the group is worked out from the records at build time, so a record
 * that is archived later leaves nothing stale behind.
 * @param {any[]} merges
 * @param {string[]} entrySlugs
 * @param {string[]} problems
 */
function checkMerges(merges, entrySlugs, problems) {
  if (!Array.isArray(merges)) {
    problems.push(`${MERGES_FILE}: the whole file is one list, as []`);
    return;
  }
  const seenIds = [];
  const seenPairs = [];
  for (const merge of merges) {
    const label = `${MERGES_FILE}: ${merge.id}`;
    checkKeys(merge, MERGE_KEYS, label, problems);
    checkRequired(merge, MERGE_REQUIRED, label, problems);
    if (!SLUG.test(String(merge.id))) {
      problems.push(`${label}: the id is lowercase letters, digits and dashes`);
    }
    if (seenIds.includes(merge.id))
      problems.push(`${label}: this id is used twice`);
    seenIds.push(merge.id);
    for (const side of ["a", "b"]) {
      if (!entrySlugs.includes(merge[side])) {
        problems.push(
          `${label}: "${side}" is not a file in ${ENTRIES_DIR}/, so there is nothing to merge`,
        );
      }
    }
    if (merge.a === merge.b) {
      problems.push(`${label}: a merge names two different entries`);
    }
    const pair = [merge.a, merge.b].sort().join(" and ");
    if (seenPairs.includes(pair)) {
      problems.push(`${label}: this pair is named twice`);
    }
    seenPairs.push(pair);
    if (!isDate(merge.date)) {
      problems.push(`${label}: "date" is a date, as 2026-12-30`);
    }
    if (merge.status !== undefined && !MERGE_STATES.includes(merge.status)) {
      problems.push(`${label}: "status" is active or archived`);
    }
  }
}

/**
 * @param {any[]} entries
 * @param {string[]} categorySlugs
 * @param {string[]} problems
 */
function checkEntries(entries, categorySlugs, problems) {
  for (const entry of entries) {
    const label = `data/entries/${entry.slug}.json`;
    checkKeys(entry, ENTRY_KEYS, label, problems);
    checkRequired(entry, ENTRY_REQUIRED, label, problems);
    if (!SLUG.test(String(entry.slug))) {
      problems.push(
        `${label}: the file name is lowercase letters, digits and dashes`,
      );
    }
    if (!isText(entry.title, 80))
      problems.push(`${label}: the title is 1 to 80 characters`);
    if (entry.description !== undefined && !isText(entry.description, 400)) {
      problems.push(`${label}: the description is 1 to 400 characters`);
    }
    if (!isHttpsUrl(entry.url))
      problems.push(`${label}: "url" is not an https address`);
    if (!categorySlugs.includes(entry.category)) {
      problems.push(
        `${label}: "${entry.category}" is not a category in data/categories.json`,
      );
    }
    if (entry.added === undefined) {
      problems.push(
        `${label}: no date, and the commit that added this file is not in this clone; a checkout without the history cannot date an entry`,
      );
    } else if (!isDate(entry.added)) {
      problems.push(`${label}: "added" is a date, as 2026-12-30`);
    }
    // A link someone found rather than made says so, and the person who found it is named the same
    // way an uploader is: a handle-shaped key that resolves to one person.
    if (entry.found !== undefined && !GITHUB_HANDLE.test(String(entry.found))) {
      problems.push(
        `${label}: "found" is a GitHub handle: letters, digits and single hyphens, not at either end, 39 at most`,
      );
    }
    if (!GITHUB_HANDLE.test(String(entry.uploader))) {
      problems.push(
        `${label}: "uploader" is a GitHub handle: letters, digits and single hyphens, not at either end, 39 at most`,
      );
    }
    if (entry.pinned !== undefined && typeof entry.pinned !== "boolean") {
      problems.push(`${label}: "pinned" is true or false`);
    }
    for (const field of ["image", "favicon"]) {
      if (entry[field] !== undefined && !isHttpsUrl(entry[field])) {
        problems.push(`${label}: "${field}" is not an https address`);
      }
    }
    if (entry.fetched !== undefined && !isDate(entry.fetched)) {
      problems.push(`${label}: "fetched" is the date the page was read`);
    }
    // A board read from disk always carries fileSlug; a board built in a test by hand may not,
    // and a fixture is not the thing this check is about.
    if (entry.fileSlug !== undefined && entry.slug !== entry.fileSlug) {
      problems.push(
        `data/entries/${entry.fileSlug}.json: the file declares "slug": "${entry.slug}", and the page is at the file's name, so the two have to be the same`,
      );
    }
  }
  // One link is one entry. Two files naming the same link put the same row on the board twice,
  // and it happened: a description edit created a second file and both were kept.
  const firstByUrl = new Map();
  for (const entry of [...entries].sort((left, right) =>
    left.slug.localeCompare(right.slug),
  )) {
    const first = firstByUrl.get(entry.url);
    if (first === undefined) {
      firstByUrl.set(entry.url, entry.slug);
      continue;
    }
    problems.push(
      `data/entries/${entry.slug}.json: names the same link as data/entries/${first}.json; one link is one entry`,
    );
  }
}

/**
 * Everything wrong with the board, as one line per problem. An empty list is a board the build
 * can publish.
 * @param {{categories: any[], people: any[], entries: any[]}} board
 * @returns {string[]}
 */
function validate(board) {
  const problems = [];
  const merges = board.merges === undefined ? [] : board.merges;
  checkCategories(board.categories, problems);
  checkPeople(board.people, problems);
  checkEntries(
    board.entries,
    board.categories.map((category) => category.slug),
    problems,
  );
  checkMerges(
    merges,
    board.entries.map((entry) => entry.slug),
    problems,
  );
  return problems;
}

/**
 * Newest first, then by slug so the order never depends on the file system.
 * @param {any[]} entries
 */
function byNewest(entries) {
  return [...entries].sort((left, right) =>
    left.added === right.added
      ? left.slug.localeCompare(right.slug)
      : right.added.localeCompare(left.added),
  );
}

/**
 * Everyone the board shows: the people who wrote a profile, and anyone an entry names who has
 * not written one yet. An entry is one file, so a first entry does not need a second file to
 * exist: the person appears under their handle until they write a profile.
 * @param {{people: any[], entries: any[]}} board
 */
function peopleOf(board) {
  const written = board.people.map((person) => ({
    bio: "",
    github: "",
    linkedin: "",
    links: {},
    youtube: "",
    ...person,
  }));
  // A person answers to two names when their file names a GitHub handle: the file's own name, which
  // is the page's address, and the handle, which is what a submission through the form writes. Both
  // have to land on one page, or one person splits into two the first time an entry arrives through
  // the form (Irvan, 1 January 2027).
  const known = written.flatMap((person) =>
    [person.handle, person.github]
      .filter((name) => typeof name === "string" && name !== "")
      .map((name) => name.toLowerCase()),
  );
  const fromEntries = board.entries
    .flatMap((entry) => [entry.uploader, entry.found])
    .filter(
      (key) =>
        typeof key === "string" &&
        key !== "" &&
        !known.includes(key.toLowerCase()),
    );
  return [
    ...written,
    ...[...new Set(fromEntries)].sort().map((handle) => ({
      bio: "",
      github: handle,
      handle,
      linkedin: "",
      links: {},
      youtube: "",
      name: handle,
    })),
  ];
}

/**
 * The person an uploader names. An entry may name a person file's own name or that person's GitHub
 * handle, and both answer with the one person, so a person never splits into two pages.
 * @param {{people: any[], entries: any[]}} board
 * @param {string} uploader
 */
function personFor(board, uploader) {
  const wanted = String(uploader).toLowerCase();
  const people = peopleOf(board);
  return (
    people.find((person) => String(person.handle).toLowerCase() === wanted) ||
    people.find(
      (person) =>
        typeof person.github === "string" &&
        person.github !== "" &&
        person.github.toLowerCase() === wanted,
    )
  );
}

/**
 * Which entries are shown as one row, worked out from the active merge records.
 *
 * A merge is a record between two entries and nothing more: the entries themselves are never
 * touched, so every entry keeps its own page and its own address whatever a merge says. Two
 * records that share an entry join three entries into one row, and archiving one of them splits
 * the row back without touching the other. That is what makes an unmerge exact: nothing was
 * overwritten, so nothing has to be restored.
 *
 * The answer is one group per entry that has company. An entry in no group is not in the map,
 * which is how a page tells a plain row from a row that stands for more than itself.
 * @param {{a: string, b: string, status?: string}[]} merges
 * @param {string[]} slugs every entry on the board
 * @returns {Map<string, string[]>} each grouped entry, and the entries it is grouped with
 */
function mergeGroups(merges, slugs) {
  const parent = new Map(slugs.map((slug) => [slug, slug]));
  const rootOf = (slug) => {
    let root = slug;
    while (parent.get(root) !== root) root = parent.get(root);
    return root;
  };
  for (const merge of merges) {
    if (merge.status === "archived") continue;
    if (!parent.has(merge.a) || !parent.has(merge.b)) continue;
    const left = rootOf(merge.a);
    const right = rootOf(merge.b);
    if (left !== right) parent.set(left, right);
  }
  const members = new Map();
  for (const slug of slugs) {
    const root = rootOf(slug);
    if (!members.has(root)) members.set(root, []);
    members.get(root).push(slug);
  }
  const groups = new Map();
  for (const group of members.values()) {
    if (group.length < 2) continue;
    for (const slug of group) groups.set(slug, group);
  }
  return groups;
}

module.exports = {
  byNewest,
  ENTRIES_DIR,
  GITHUB_HANDLE,
  MERGES_FILE,
  mergeGroups,
  peopleOf,
  personFor,
  isDate,
  isHttpsUrl,
  loadBoard,
  withoutNotes,
  validate,
};
