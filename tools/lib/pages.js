// The pages, as strings. One function per page, no framework and no templating language: the
// board is small enough that the HTML is easier to read than a template that produces it.
//
// Every page takes `base`, the path back to the site root, so a page at e/bcindo/index.html
// links to ../../c/community/ and the same markup works at any depth. tools/check_links.js reads
// the built pages and fails a link that does not resolve, which is what keeps that honest.
"use strict";

const { byNewest, peopleOf } = require("./board");

const REPO = "https://github.com/irvan-putra/semat";
const ESCAPES = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * @param {unknown} value
 * @returns {string}
 */
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ESCAPES[character]);
}

/**
 * @param {string} value a date as 2026-12-30
 */
function formatDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

/**
 * @param {{base: string, title: string, description: string, body: string}} page
 */
function layout(page) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(page.title)}</title>
<meta name="description" content="${escapeHtml(page.description)}">
<link rel="stylesheet" href="${page.base}assets/site.css">
</head>
<body>
<header class="bar">
<a class="brand" href="${page.base}">semat</a>
<p class="tagline">Links the Build Club Jakarta group shares, kept where the chat cannot bury them.</p>
</header>
<main id="main">
${page.body}
</main>
<footer class="bar">
<p><a href="${REPO}">The repository</a>: an entry is a pull request, and the review is the approval.</p>
<p>Built with AI assistance at Irvan's direction, and not everything here has been reviewed by him. <a href="${REPO}/blob/main/AI-DECLARATION.md">AI-DECLARATION.md</a>.</p>
</footer>
<script src="${page.base}assets/feedback.js" defer></script>
<script src="${page.base}assets/counts.js" defer></script>
</body>
</html>
`;
}

/**
 * The three numbers at the top of the board.
 * @param {{categories: any[], people: any[], entries: any[]}} board
 */
function counters(board) {
  return `<ul class="counters">
<li><strong>${board.entries.length}</strong> links</li>
<li><strong>${board.categories.length}</strong> categories</li>
<li><strong>${peopleOf(board).length}</strong> people</li>
</ul>`;
}

/**
 * One entry in a list: the link, what it is, and who to thank for it.
 * @param {any} entry
 * @param {{categories: any[], people: any[]}} board
 * @param {string} base
 */
function entryItem(entry, board, base) {
  const category = board.categories.find(
    (item) => item.slug === entry.category,
  );
  const person = peopleOf(board).find((item) => item.handle === entry.uploader);
  const pin = entry.pinned === true ? ' <span class="pin">pinned</span>' : "";
  return `<li class="entry">
<h3><a href="${escapeHtml(entry.url)}" rel="noopener noreferrer">${escapeHtml(entry.title)}</a>${pin}</h3>
<p class="description">${escapeHtml(entry.description)}</p>
<p class="meta"><a href="${base}p/${person.handle}/">${escapeHtml(person.name)}</a> · <a href="${base}c/${category.slug}/">${escapeHtml(category.name)}</a> · <time datetime="${entry.added}">${formatDate(entry.added)}</time> · <a href="${base}e/${entry.slug}/">feedback</a></p>
</li>`;
}

/**
 * @param {any[]} entries
 * @param {{categories: any[], people: any[]}} board
 * @param {string} base
 */
function entryList(entries, board, base) {
  if (entries.length === 0) return '<p class="empty">Nothing here yet.</p>';
  return `<ul class="entries">
${entries.map((entry) => entryItem(entry, board, base)).join("\n")}
</ul>`;
}

/**
 * The comment box and the counter are filled by their own scripts; with nothing configured they
 * stay as they are here, and the page says why.
 * @param {string} what
 */
function feedbackBox(what) {
  return `<section class="feedback" aria-labelledby="feedback-heading">
<h2 id="feedback-heading">Feedback</h2>
<p class="note">Comments on ${escapeHtml(what)} open in a box that needs a GitHub sign-in, and each thread is an issue in the repository.</p>
<div data-feedback></div>
</section>`;
}

/**
 * @param {string} slug
 */
function counterLine(slug) {
  return `<p class="counter" data-count-key="e/${slug}" hidden><span data-count="opens"></span> opens · <span data-count="clicks"></span> clicks · both counts update about every four hours</p>`;
}

/**
 * @param {string} url the new-file page, skeleton and file name already in it
 */
function addEntryBox(url) {
  return `<section class="add" aria-labelledby="add-heading">
<h2 id="add-heading">Add an entry</h2>
<p class="note">Opens GitHub's new-file page with the entry started for you: change the fields, name the file after the link, and propose it. It arrives as a pull request, and nothing shows here until it has been reviewed.</p>
<p><a class="button" href="${escapeHtml(url)}">Add an entry</a></p>
</section>`;
}

/**
 * @param {{categories: any[], people: any[], entries: any[]}} board
 * @param {string} addEntryUrl
 */
function indexPage(board, addEntryUrl) {
  const pinned = board.entries.filter((entry) => entry.pinned === true);
  const pinnedSection =
    pinned.length === 0
      ? ""
      : `<section class="group" aria-labelledby="pinned-heading">
<h2 id="pinned-heading">Pinned</h2>
${entryList(pinned, board, "")}
</section>`;
  const sections = board.categories.map((category) => {
    const entries = board.entries.filter(
      (entry) => entry.category === category.slug,
    );
    return `<section class="group" aria-labelledby="c-${category.slug}">
<h2 id="c-${category.slug}"><a href="c/${category.slug}/">${escapeHtml(category.name)}</a></h2>
<p class="note">${escapeHtml(category.description)}</p>
${entryList(byNewest(entries), board, "")}
</section>`;
  });
  return layout({
    base: "",
    title: "semat: the group's links, kept",
    description:
      "A board for the links the Build Club Jakarta group shares, grouped by category and by who posted them.",
    body: `${counters(board)}
${addEntryBox(addEntryUrl)}
${pinnedSection}
${sections.join("\n")}
${feedbackBox("the board")}`,
  });
}

/**
 * @param {{categories: any[], people: any[], entries: any[]}} board
 * @param {any} category
 */
function categoryPage(board, category) {
  const entries = byNewest(
    board.entries.filter((entry) => entry.category === category.slug),
  );
  return layout({
    base: "../../",
    title: `${category.name}: semat`,
    description: category.description,
    body: `<p class="crumb"><a href="../../">the board</a></p>
<h1>${escapeHtml(category.name)}</h1>
<p class="note">${escapeHtml(category.description)}</p>
${entryList(entries, board, "../../")}
${feedbackBox(`the ${category.name} list`)}`,
  });
}

/**
 * @param {{categories: any[], people: any[], entries: any[]}} board
 * @param {any} person
 */
function personPage(board, person) {
  const entries = byNewest(
    board.entries.filter((entry) => entry.uploader === person.handle),
  );
  const links = Object.entries(person.links);
  const linkList =
    links.length === 0
      ? ""
      : `<p class="elsewhere">${links
          .map(
            ([name, url]) =>
              `<a href="${escapeHtml(url)}" rel="noopener noreferrer">${escapeHtml(name)}</a>`,
          )
          .join(" · ")}</p>`;
  return layout({
    base: "../../",
    title: `${person.name}: semat`,
    description: `The links ${person.name} posted to the board.`,
    body: `<p class="crumb"><a href="../../">the board</a></p>
<h1>${escapeHtml(person.name)}</h1>
${person.bio === "" ? "" : `<p class="note">${escapeHtml(person.bio)}</p>`}
${linkList}
<p class="count">${entries.length} link${entries.length === 1 ? "" : "s"} posted</p>
${entryList(entries, board, "../../")}`,
  });
}

/**
 * @param {{categories: any[], people: any[], entries: any[]}} board
 * @param {any} entry
 */
function entryPage(board, entry) {
  const category = board.categories.find(
    (item) => item.slug === entry.category,
  );
  const person = peopleOf(board).find((item) => item.handle === entry.uploader);
  return layout({
    base: "../../",
    title: `${entry.title}: semat`,
    description: entry.description,
    body: `<p class="crumb"><a href="../../">the board</a> · <a href="../../c/${category.slug}/">${escapeHtml(category.name)}</a></p>
<h1>${escapeHtml(entry.title)}</h1>
<p class="description">${escapeHtml(entry.description)}</p>
<p class="meta"><a href="../../p/${person.handle}/">${escapeHtml(person.name)}</a> · <time datetime="${entry.added}">${formatDate(entry.added)}</time></p>
${counterLine(entry.slug)}
<p class="open"><a class="button" href="${escapeHtml(entry.url)}" data-goatcounter-click="/e/${entry.slug}/click" rel="noopener noreferrer">Open the link</a></p>
${feedbackBox(entry.title)}`,
  });
}

module.exports = {
  addEntryBox,
  categoryPage,
  counters,
  entryPage,
  escapeHtml,
  formatDate,
  indexPage,
  personPage,
};
