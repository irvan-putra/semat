// Reading the board and saying what is wrong with it.
//
// The board is data, not code: one JSON file per entry under data/entries/, one per person
// under data/people/, and the categories in one file. An entry arrives as a pull request that
// adds its file, so the review is the approval, and this module is what a reviewer's checks and
// the build both read. Every rule here prints a line naming the file and the field, because a
// pull request's author needs to know which file to fix.
"use strict";

const fs = require("fs");
const path = require("path");

const ENTRY_KEYS = [
  "added",
  "category",
  "description",
  "favicon",
  "fetched",
  "image",
  "pinned",
  "slug",
  "title",
  "uploader",
  "url",
];
const ENTRY_REQUIRED = [
  "added",
  "category",
  "description",
  "title",
  "uploader",
  "url",
];
const PERSON_KEYS = ["bio", "handle", "links", "name"];
const PERSON_REQUIRED = ["bio", "name"];
const CATEGORY_KEYS = ["description", "name", "slug"];

const ENTRIES_DIR = path.join("data", "entries");
const PEOPLE_DIR = path.join("data", "people");

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** @param {string} file */
function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

/** @param {string} dir */
function jsonFiles(dir) {
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort();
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
    people: jsonFiles(peopleDir).map((name) => ({
      handle: path.basename(name, ".json"),
      ...readJson(path.join(peopleDir, name)),
    })),
    entries: jsonFiles(entriesDir).map((name) => ({
      slug: path.basename(name, ".json"),
      ...readJson(path.join(entriesDir, name)),
    })),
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
    if (!isText(person.bio, 200))
      problems.push(`${label}: the bio is 1 to 200 characters`);
    if (person.links !== undefined) {
      for (const [name, url] of Object.entries(person.links)) {
        if (!isText(name, 30))
          problems.push(`${label}: a link label is 1 to 30 characters`);
        if (!isHttpsUrl(url))
          problems.push(`${label}: the link "${name}" is not an https address`);
      }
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
    if (!isText(entry.description, 400)) {
      problems.push(`${label}: the description is 1 to 400 characters`);
    }
    if (!isHttpsUrl(entry.url))
      problems.push(`${label}: "url" is not an https address`);
    if (!categorySlugs.includes(entry.category)) {
      problems.push(
        `${label}: "${entry.category}" is not a category in data/categories.json`,
      );
    }
    if (!isDate(entry.added))
      problems.push(`${label}: "added" is a date, as 2026-12-30`);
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
  checkCategories(board.categories, problems);
  checkPeople(board.people, problems);
  checkEntries(
    board.entries,
    board.categories.map((category) => category.slug),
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
  const written = board.people.map((person) => ({ links: {}, ...person }));
  const known = written.map((person) => person.handle);
  const fromEntries = board.entries
    .filter((entry) => !known.includes(entry.uploader))
    .map((entry) => entry.uploader);
  return [
    ...written,
    ...[...new Set(fromEntries)].sort().map((handle) => ({
      bio: "",
      handle,
      links: {},
      name: handle,
    })),
  ];
}

module.exports = {
  byNewest,
  ENTRIES_DIR,
  peopleOf,
  isDate,
  isHttpsUrl,
  loadBoard,
  validate,
};
