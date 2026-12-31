// The pages, as strings. One function per page, no framework and no templating language: the
// board is small enough that the HTML is easier to read than a template that produces it.
//
// Every page takes `base`, the path back to the site root, so a page at e/bcindo/index.html
// links to ../../c/community/ and the same markup works at any depth. tools/check_links.js reads
// the built pages and fails a link that does not resolve, which is what keeps that honest.
"use strict";

const { byNewest, mergeGroups, peopleOf } = require("./board");

const REPO = "https://github.com/irvan-putra/semat";

// The most characters that still fit on one line of a row, measured rather than guessed: at the
// narrowest width the board is read at (390px), the description column is 358px wide, and at 13px
// the widest font in the stack puts about 6.7px on a character, so about 53 characters fit. The
// threshold sits under that to leave room for wide glyphs. A description longer than this is the
// one that gets a caret; a shorter one must not, because a caret over text that already fits
// opens nothing.
const DESCRIPTION_LINE = 48;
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
 * @param {{base: string, title: string, description: string, body: string, nav: string}} page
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
<div class="head">
<a class="brand" href="${page.base}">semat</a>
${page.nav}
</div>
</header>
<main id="main">
${page.body}
</main>
<footer class="bar">
<p>Built with AI assistance at Irvan's direction, and not everything here has been reviewed by him.</p>
<p>See <a href="${REPO}/blob/main/AI-DECLARATION.md">AI-DECLARATION.md</a>.</p>
</footer>
<script src="${page.base}assets/feedback.js" defer></script>
<script src="${page.base}assets/counts.js" defer></script>
<script src="${page.base}assets/add-entry.js" defer></script>
<script src="${page.base}assets/images.js" defer></script>
</body>
</html>
`;
}

/**
 * The three numbers at the top of a page, each one a link to the list it counts.
 *
 * No script is involved: the count is an ordinary link. On the board it opens that list; on a list
 * it points back at the board, so pressing the same count twice reads as a toggle rather than a
 * one-way jump.
 * @param {{categories: any[], people: any[], entries: any[]}} board
 * @param {{base?: string, current?: string}} [where]
 */
function counters(board, where) {
  const options = where === undefined ? {} : where;
  const base = options.base === undefined ? "" : options.base;
  const current = options.current === undefined ? "" : options.current;
  const add = options.add === undefined ? "" : options.add;
  const home = base === "" ? "#entries" : base;
  const PLURAL = { category: "categories", link: "links", person: "people" };
  const one = (count, word) => `${count} ${count === 1 ? word : PLURAL[word]}`;
  const item = (count, word, href) =>
    current === word
      ? `<span class="here">${one(count, word)}</span>`
      : `<a href="${href}">${one(count, word)}</a>`;
  const button = add === "" ? "" : ` ${addEntryButton(add)}`;
  return `<div class="tally">${item(board.entries.length, "link", home)} · ${item(board.categories.length, "category", `${base}c/`)} · ${item(peopleOf(board).length, "person", `${base}p/`)}${button}</div>`;
}

/**
 * The merge records a board carries. A board with none is a board whose file is absent, and that
 * is every board that has never merged anything.
 * @param {{merges?: any[]}} board
 */
function mergesOf(board) {
  return board.merges === undefined ? [] : board.merges;
}

/**
 * The description on a row: one line when it fits, and a line with a caret when it does not. The
 * caret is a `details` whose `summary` is the text itself, so nothing is written twice: closed it
 * is the one clamped line, open it is the whole sentence, in place, and the row grows only by the
 * text it reveals. It works with no script, and the browser gives it the keyboard for free.
 * @param {any} entry
 */
function descriptionRow(entry) {
  const text = escapeHtml(entry.description);
  if (entry.description.length <= DESCRIPTION_LINE) {
    return `<p class="description">${text}</p>`;
  }
  return `<details class="long">
<summary class="description">${text}</summary>
</details>`;
}

/**
 * One row in a list: the link, the one line that says what it is, and who to thank for it.
 *
 * The row is three short lines and no box: the title with the site it goes to, a clamped line of
 * description, then the person, the date and the way into the entry's own page. A row that stands
 * for a merged group says how many other links are in it and links to the page that lists them.
 * @param {any} entry
 * @param {{categories: any[], people: any[]}} board
 * @param {string} base
 * @param {string[]} others the other entries this one is merged with
 */
function entryItem(entry, board, base, others) {
  const category = board.categories.find(
    (item) => item.slug === entry.category,
  );
  const person = peopleOf(board).find((item) => item.handle === entry.uploader);
  const pin = entry.pinned === true ? ' <span class="pin">pinned</span>' : "";
  const icon =
    entry.favicon === undefined
      ? ""
      : `<img class="favicon" src="${escapeHtml(entry.favicon)}" alt="" width="16" height="16" data-drop-if-broken> `;
  const domain = new URL(entry.url).hostname.replace(/^www\./, "");
  const more =
    others.length === 0
      ? ""
      : ` · <a href="${base}e/${entry.slug}/">+${others.length} more</a>`;
  return `<li class="entry">
<h3><a href="${escapeHtml(entry.url)}" rel="noopener noreferrer">${escapeHtml(entry.title)}</a> <span class="where">${icon}${escapeHtml(domain)}</span>${pin}</h3>
${descriptionRow(entry)}
<p class="meta"><a href="${base}p/${person.handle}/">${escapeHtml(person.name)}</a> · <time datetime="${entry.added}">${formatDate(entry.added)}</time> · <a href="${base}c/${category.slug}/">${escapeHtml(category.name)}</a> · <a href="${base}e/${entry.slug}/">feedback</a>${more}</p>
</li>`;
}

/**
 * The rows of one list: an entry on its own is one row, and entries merged together are one row
 * for the newest of them that this list holds, with the rest counted and linked.
 * @param {any[]} entries newest first
 * @param {{categories: any[], people: any[], entries: any[], merges?: any[]}} board
 * @param {string} base
 */
function entryList(entries, board, base) {
  if (entries.length === 0) return '<p class="empty">Nothing here yet.</p>';
  const groups = mergeGroups(
    mergesOf(board),
    board.entries.map((entry) => entry.slug),
  );
  const shown = new Set();
  const rows = [];
  for (const entry of entries) {
    const group = groups.get(entry.slug);
    if (group === undefined) {
      rows.push({ entry, others: [] });
      continue;
    }
    if (shown.has(group)) continue;
    shown.add(group);
    rows.push({
      entry,
      others: group.filter((slug) => slug !== entry.slug),
    });
  }
  return `<ul class="entries">
${rows.map((row) => entryItem(row.entry, board, base, row.others)).join("\n")}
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
function addEntryButton(url) {
  return `<a class="button" href="${escapeHtml(url)}" data-add-entry aria-label="Add an entry">Add</a>`;
}

/**
 * @param {{categories: any[], people: any[], entries: any[]}} board
 * @param {string} addEntryUrl
 */
function indexPage(board, addEntryUrl) {
  const pinned = byNewest(
    board.entries.filter((entry) => entry.pinned === true),
  );
  const rest = byNewest(board.entries.filter((entry) => entry.pinned !== true));
  return layout({
    base: "",
    nav: counters(board, { current: "link", add: addEntryUrl }),
    title: "semat: the group's links, kept",
    description:
      "A board for the links the Build Club Jakarta group shares, in one list, with each entry's category beside its date.",
    body: `<div id="entries">
${entryList([...pinned, ...rest], board, "")}
</div>
${feedbackBox("the board")}`,
  });
}

/**
 * Every category, each one a link to its own page.
 * @param {{categories: any[], people: any[], entries: any[]}} board
 */
function categoriesPage(board, addEntryUrl) {
  const rows = board.categories
    .map((category) => {
      const count = board.entries.filter(
        (entry) => entry.category === category.slug,
      ).length;
      return `<li class="entry">
<h3><a href="${category.slug}/">${escapeHtml(category.name)}</a></h3>
<p class="description">${escapeHtml(category.description)}</p>
<p class="meta">${count} link${count === 1 ? "" : "s"}</p>
</li>`;
    })
    .join("\n");
  return layout({
    base: "../",
    nav: counters(board, {
      base: "../",
      current: "category",
      add: addEntryUrl,
    }),
    title: "Categories: semat",
    description: "Every category on the board, and what is filed under it.",
    body: `<p class="crumb"><a href="../">the board</a></p>
<h1>Categories</h1>
${counters(board, { base: "../", current: "categories" })}
<ul class="entries">
${rows}
</ul>`,
  });
}

/**
 * Everyone with a page on the board, each one a link to theirs.
 * @param {{categories: any[], people: any[], entries: any[]}} board
 */
function peoplePage(board, addEntryUrl) {
  const rows = peopleOf(board)
    .map((person) => {
      const count = board.entries.filter(
        (entry) => entry.uploader === person.handle,
      ).length;
      return `<li class="entry">
<h3><a href="${person.handle}/">${escapeHtml(person.name)}</a></h3>
${person.bio === "" ? "" : `<p class="description">${escapeHtml(person.bio)}</p>`}
<p class="meta">${count} link${count === 1 ? "" : "s"}</p>
</li>`;
    })
    .join("\n");
  return layout({
    base: "../",
    nav: counters(board, { base: "../", current: "person", add: addEntryUrl }),
    title: "People: semat",
    description: "Everyone who has posted a link to the board.",
    body: `<p class="crumb"><a href="../">the board</a></p>
<h1>People</h1>
${counters(board, { base: "../", current: "people" })}
<ul class="entries">
${rows}
</ul>`,
  });
}

/**
 * @param {{categories: any[], people: any[], entries: any[]}} board
 * @param {any} category
 */
function categoryPage(board, category, addEntryUrl) {
  const entries = byNewest(
    board.entries.filter((entry) => entry.category === category.slug),
  );
  return layout({
    base: "../../",
    nav: counters(board, {
      base: "../../",
      current: "category",
      add: addEntryUrl,
    }),
    title: `${category.name}: semat`,
    description: category.description,
    body: `<p class="crumb"><a href="../../">the board</a></p>
<h1>${escapeHtml(category.name)}</h1>
${counters(board, { base: "../../", current: "categories" })}
<p class="note">${escapeHtml(category.description)}</p>
${entryList(entries, board, "../../")}
${feedbackBox(`the ${category.name} list`)}`,
  });
}

/**
 * @param {{categories: any[], people: any[], entries: any[]}} board
 * @param {any} person
 */
function personPage(board, person, addEntryUrl) {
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
    nav: counters(board, {
      base: "../../",
      current: "person",
      add: addEntryUrl,
    }),
    title: `${person.name}: semat`,
    description: `The links ${person.name} posted to the board.`,
    body: `<p class="crumb"><a href="../../">the board</a></p>
<h1>${escapeHtml(person.name)}</h1>
${counters(board, { base: "../../", current: "people" })}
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
function entryPage(board, entry, addEntryUrl) {
  const category = board.categories.find(
    (item) => item.slug === entry.category,
  );
  const person = peopleOf(board).find((item) => item.handle === entry.uploader);
  const groups = mergeGroups(
    mergesOf(board),
    board.entries.map((item) => item.slug),
  );
  const group = groups.get(entry.slug);
  const others =
    group === undefined ? [] : group.filter((slug) => slug !== entry.slug);
  const also =
    others.length === 0
      ? ""
      : `<p class="also">Merged with ${others
          .map((slug) => {
            const other = board.entries.find((item) => item.slug === slug);
            return `<a href="../../e/${slug}/">${escapeHtml(other.title)}</a>`;
          })
          .join(" and ")}. Each keeps its own page.</p>`;
  const thumb =
    entry.image === undefined
      ? ""
      : `<p><img class="thumb wide" src="${escapeHtml(entry.image)}" alt="" loading="lazy" data-drop-if-broken></p>`;
  return layout({
    base: "../../",
    nav: counters(board, { base: "../../", add: addEntryUrl }),
    title: `${entry.title}: semat`,
    description: entry.description,
    body: `<p class="crumb"><a href="../../">the board</a> · <a href="../../c/${category.slug}/">${escapeHtml(category.name)}</a></p>
<h1>${escapeHtml(entry.title)}</h1>
<p class="description">${escapeHtml(entry.description)}</p>
<p class="meta"><a href="../../p/${person.handle}/">${escapeHtml(person.name)}</a> · <time datetime="${entry.added}">${formatDate(entry.added)}</time></p>
${also}
${thumb}
${counterLine(entry.slug)}
<p class="open"><a class="button" href="${escapeHtml(entry.url)}" data-goatcounter-click="/e/${entry.slug}/click" rel="noopener noreferrer">Open the link</a></p>
${feedbackBox(entry.title)}`,
  });
}

module.exports = {
  addEntryButton,
  DESCRIPTION_LINE,
  descriptionRow,
  categoriesPage,
  categoryPage,
  counters,
  entryPage,
  escapeHtml,
  formatDate,
  indexPage,
  peoplePage,
  personPage,
};
