// The pages, as strings. One function per page, no framework and no templating language: the
// board is small enough that the HTML is easier to read than a template that produces it.
//
// Every page takes `base`, the path back to the site root, so a page at e/bcindo/index.html
// links to ../../c/community/ and the same markup works at any depth. tools/check_links.js reads
// the built pages and fails a link that does not resolve, which is what keeps that honest.
"use strict";

const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const { byNewest, mergeGroups, peopleOf, personFor } = require("./board");

const REPO = "https://github.com/irvan-putra/semat";

// Every asset a page loads is named with the first eight characters of the file's own sha256, so
// its address changes when its content does. The server tells browsers to keep an asset for ten
// minutes, and on 1 January 2027 that was long enough for Irvan to reload the people page and
// still run the old shuffle.js: the deploy was right and his copy was not. A version taken from
// the bytes cannot go stale, and it costs one read per page rather than a build step.
const SITE_ASSETS = path.join(__dirname, "..", "..", "site", "assets");

/**
 * The version an asset's address carries: the first eight characters of its sha256.
 * @param {string} dir the directory the asset is in
 * @param {string} name the asset's file name
 */
function assetVersion(dir, name) {
  return createHash("sha256")
    .update(fs.readFileSync(path.join(dir, name)))
    .digest("hex")
    .slice(0, 8);
}

/**
 * The address a page loads an asset from, versioned by that asset's own content.
 * @param {string} base the path back to the site root
 * @param {string} name the asset's file name
 */
function assetUrl(base, name) {
  return `${base}assets/${name}?v=${assetVersion(SITE_ASSETS, name)}`;
}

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
 * The document title: the page's own name, with the site's name after it when the two fit in the
 * 70 characters a search result shows. A name that fills the tag keeps itself whole and loses the
 * suffix: the name is what the page is about, and the site is in the address and the header already.
 * @param {string} name
 */
function documentTitle(name) {
  const suffix = ": semat";
  return name.length + suffix.length <= 70 ? name + suffix : name;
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
<link rel="stylesheet" href="${assetUrl(page.base, "site.css")}">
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
<script src="${assetUrl(page.base, "feedback.js")}" defer></script>
<script src="${assetUrl(page.base, "counts.js")}" defer></script>
<script src="${assetUrl(page.base, "add-entry.js")}" defer></script>
<script src="${assetUrl(page.base, "submit.js")}" defer></script>
<script src="${assetUrl(page.base, "images.js")}" defer></script>
<script src="${assetUrl(page.base, "copy.js")}" defer></script>
<script src="${assetUrl(page.base, "shuffle.js")}" defer></script>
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
  const button = add === "" ? "" : ` ${addEntryButton(`${base}add/`)}`;
  return `<div class="tally">${item(board.entries.length, "link", home)} · ${item(board.categories.length, "category", `${base}category/`)} · ${item(peopleOf(board).length, "person", `${base}person/`)}${button}</div>`;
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
 * Where a link lives, as the row says it: a site's own name, and for a GitHub address the
 * repository's, because github.com alone says nothing about which of them a row is (Irvan,
 * 1 January 2027: a repository is labelled as a repository, not as a site).
 * @param {string} url
 */
function whereItLives(url) {
  const parsed = new URL(url);
  const host = parsed.hostname.replace(/^www\./, "");
  if (host !== "github.com") return host;
  const parts = parsed.pathname.split("/").filter((part) => part !== "");
  return parts.length < 2 ? host : `github.com/${parts[0]}/${parts[1]}`;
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
  const person = personFor(board, entry.uploader);
  const pin = entry.pinned === true ? ' <span class="pin">pinned</span>' : "";
  const icon =
    entry.favicon === undefined
      ? ""
      : `<img class="favicon" src="${escapeHtml(entry.favicon)}" alt="" width="16" height="16" data-drop-if-broken> `;
  const domain = whereItLives(entry.url);
  const more =
    others.length === 0
      ? ""
      : ` · <a href="${base}entry/${entry.slug}/">+${others.length} more</a>`;
  return `<li class="entry">
<h3><a href="${escapeHtml(entry.url)}" rel="noopener noreferrer">${escapeHtml(entry.title)}</a> <span class="where">${icon}${escapeHtml(domain)}</span>${pin}</h3>
${entry.description === undefined ? "" : `<p class="description">${escapeHtml(entry.description)}</p>`}
<p class="meta"><a href="${base}person/${person.handle}/">${escapeHtml(person.name)}</a> · <time datetime="${entry.added}">${formatDate(entry.added)}</time> · <a href="${base}category/${category.slug}/">${escapeHtml(category.name)}</a> · <a href="${base}entry/${entry.slug}/">feedback</a>${more}</p>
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
  // Every list of entries is drawn by this one function, so marking it here is what makes the board,
  // a category page and a person page shuffle the same way: one marker, one implementation
  // (Irvan, 1 January 2027: "randomize the order inside category and person page").
  return `<ul class="entries" data-shuffle>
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
  // The key is the route: counts.js reads the two numbers from it and sends the visit under it, so
  // the entry's counter follows the page. Moving it starts every entry's counts again from zero,
  // which is what Irvan chose over carrying the old numbers across (1 January 2027).
  return `<p class="counter" data-count-key="entry/${slug}" hidden><span data-count="opens"></span> opens · <span data-count="clicks"></span> clicks</p>`;
}

/**
 * The button in the header. It opens the form: one box for the link, one of the categories, and
 * the board reads the rest from the page. The guide is one line further on, for anyone who would
 * rather write the file by hand.
 * @param {string} href the form, from the page it sits on
 */
function addEntryButton(href) {
  return `<a class="button" href="${escapeHtml(href)}" aria-label="Add a link">+</a>`;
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
    body: `<h1>Categories</h1>
<ul class="entries">
${rows}
</ul>
${feedbackBox("the categories list")}`,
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
        (entry) => personFor(board, entry.uploader).handle === person.handle,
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
    body: `<h1>People</h1>
<ul class="entries" data-shuffle>
${rows}
</ul>
${feedbackBox("the people list")}`,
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
    title: documentTitle(category.name),
    description: category.description,
    body: `<h1>${escapeHtml(category.name)}</h1>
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
    board.entries.filter(
      (entry) => personFor(board, entry.uploader).handle === person.handle,
    ),
  );
  // The handle is a GitHub handle, so the profile link is part of the page rather than something a
  // person has to write a file for. data/people/<handle>.json is optional: it adds a bio and any
  // other link, and a file that names its own GitHub link keeps it (Irvan, 1 January 2027).
  // A person is known by whichever of the two profiles their file names, and by neither until
  // someone writes one: the page lists what it has rather than a row with a hole in it.
  const links = {
    ...(person.github ? { GitHub: `https://github.com/${person.github}` } : {}),
    ...(person.linkedin ? { LinkedIn: person.linkedin } : {}),
    ...(person.youtube ? { YouTube: person.youtube } : {}),
    ...person.links,
  };
  // A person whose GitHub account is not known has nothing to list: the page carries their name
  // and their links, and draws no empty paragraph for a link it does not have.
  const linkList =
    Object.keys(links).length === 0
      ? ""
      : `<p class="elsewhere">${Object.entries(links)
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
    title: documentTitle(person.name),
    description: `The links ${person.name} posted to the board.`,
    body: `<h1>${escapeHtml(person.name)}</h1>
${person.bio === "" ? "" : `<p class="note">${escapeHtml(person.bio)}</p>`}
${linkList}
<p class="count">${entries.length} link${entries.length === 1 ? "" : "s"} posted</p>
${entryList(entries, board, "../../")}
${feedbackBox(`${person.name}'s links`)}`,
  });
}

/**
 * The video a link points at, when it points at one: YouTube's watch, share, embed and shorts
 * addresses all name the same id, and anything else is not a video. Irvan asked on 1 January 2027
 * for a player on a video's page, loaded only when the reader asks for it.
 * @param {string} url
 */
function youtubeId(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  if (host === "youtu.be") {
    const id = parsed.pathname.slice(1).split("/")[0];
    return id === "" ? null : id;
  }
  if (host !== "youtube.com" && host !== "m.youtube.com") return null;
  if (parsed.pathname === "/watch") {
    const id = parsed.searchParams.get("v");
    return id === null || id === "" ? null : id;
  }
  const parts = parsed.pathname.split("/").filter((part) => part !== "");
  if (parts.length >= 2 && ["embed", "shorts", "live"].includes(parts[0])) {
    return parts[1];
  }
  return null;
}

/**
 * The player, in the page as it is built: a frame on the no-cookie host, without autoplay, so the
 * video is there when the page opens and the reader presses YouTube's own play (Irvan,
 * 1 January 2027: an embed, not a button that has to be pressed first). The page's own link stays
 * below it, which is the way through with scripts off or a frame that will not load.
 * @param {string} id
 */
function youtubeEmbed(id) {
  const src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}`;
  // No width or height attribute: the frame takes the width of the column it sits in, which is what
  // keeps it inside a phone (Irvan, 1 January 2027). The stylesheet sets the 16:9 shape, and a frame
  // with no attribute at all still fits when the stylesheet is stale or missing.
  return `<div class="embed"><iframe src="${escapeHtml(src)}" title="The video" loading="lazy" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`;
}

/**
 * @param {{categories: any[], people: any[], entries: any[]}} board
 * @param {any} entry
 */
function entryPage(board, entry, addEntryUrl) {
  const category = board.categories.find(
    (item) => item.slug === entry.category,
  );
  const person = personFor(board, entry.uploader);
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
            return `<a href="../../entry/${slug}/">${escapeHtml(other.title)}</a>`;
          })
          .join(" and ")}. Each keeps its own page.</p>`;
  const thumb =
    entry.image === undefined
      ? ""
      : `<p><img class="thumb wide" src="${escapeHtml(entry.image)}" alt="" loading="lazy" data-drop-if-broken></p>`;
  // The same icon a board row draws, beside the title it belongs to: a page about a link shows the
  // site it goes to. An entry with no icon draws nothing rather than a hole, and one with an icon
  // and no share image keeps the icon and loses the thumbnail.
  const icon =
    entry.favicon === undefined
      ? ""
      : `<img class="favicon" src="${escapeHtml(entry.favicon)}" alt="" width="16" height="16" data-drop-if-broken> `;
  return layout({
    base: "../../",
    nav: counters(board, { base: "../../", add: addEntryUrl }),
    title: documentTitle(entry.title),
    description:
      entry.description === undefined
        ? `${entry.title}, a link on semat.`
        : entry.description,
    body: `<p class="crumb"><a href="../../category/${category.slug}/">${escapeHtml(category.name)}</a></p>
<h1>${icon}${escapeHtml(entry.title)}</h1>
${entry.description === undefined ? "" : `<p class="description">${escapeHtml(entry.description)}</p>`}
<p class="meta"><a href="../../person/${person.handle}/">${escapeHtml(person.name)}</a> · <time datetime="${entry.added}">${formatDate(entry.added)}</time></p>
${also}
${thumb}
${unmergeBox(board, entry)}
${counterLine(entry.slug)}
${youtubeId(entry.url) === null ? "" : youtubeEmbed(youtubeId(entry.url))}
<p class="open"><a class="button" href="${escapeHtml(entry.url)}" data-goatcounter-click="/entry/${entry.slug}/click" rel="noopener noreferrer">Open the link</a></p>
${feedbackBox(entry.title)}`,
  });
}

/**
 * The way out of a merge, on the page of each entry it holds together.
 *
 * GitHub's pre-filled new-file page only works for a file that does not exist yet, so a merge
 * cannot be undone by one tap the way an entry can be added. What is offered instead is the same
 * act in two steps that do not involve writing JSON by hand: the merge file with this record
 * already gone, ready to copy, and the edit page that file goes into.
 * @param {{merges?: object[]}} board
 * @param {{slug: string}} entry
 * @returns {string} the section, or nothing when the entry is not merged
 */
function unmergeBox(board, entry) {
  const merges = mergesOf(board);
  const naming = merges.filter(
    (merge) => merge.a === entry.slug || merge.b === entry.slug,
  );
  // An archived merge is one the board has already put back, so there is nothing to undo and no
  // box. A record naming this entry that is still active is what the box takes out.
  if (!naming.some((merge) => merge.status !== "archived")) return "";
  const left = merges.filter((merge) => !naming.includes(merge));
  return `<section class="unmerge" aria-labelledby="unmerge-heading">
<h2 id="unmerge-heading">Undo this merge</h2>
<p>The merge is one record in <code>data/merges.json</code>. Take it out and the two rows come back; neither entry file changes.</p>
<div class="prompt">
<pre id="unmerge-block" tabindex="0">${escapeHtml(`${JSON.stringify(left, null, 2)}\n`)}</pre>
<button type="button" class="button" data-copy="unmerge-block">Copy the file without this record</button>
</div>
<p><a class="button" href="${REPO}/edit/main/data/merges.json">Open the merge file</a></p>
</section>`;
}

/**
 * The form: one box for the link and a button for each category, and nothing else.
 *
 * It is a plain form with no script. Pressing submit is a GET to GitHub's own new-issue screen
 * with the form's two fields in the address, and the issue form's field ids are `url` and
 * `category`, so the two sides agree without anything of ours running.
 * @param {{categories: any[], people: any[], entries: any[]}} board
 * @param {string} addEntryUrl
 */
function addPage(board, addEntryUrl) {
  const choices = board.categories
    .map(
      (category, index) => `<label class="choice">
<input type="radio" name="category" value="${escapeHtml(category.slug)}"${index === 0 ? " checked" : ""} required>
<span class="choice-name">${escapeHtml(category.name)}</span> <span class="choice-what">${escapeHtml(category.description)}</span>
</label>`,
    )
    .join("\n");
  return layout({
    base: "../",
    nav: counters(board, { base: "../", add: addEntryUrl }),
    title: "Add a link: semat",
    description:
      "One box for the link, one of the categories, and the board reads the rest from the page.",
    body: `<h1>Add a link</h1>
<p class="description">Paste the link and pick a category. Nothing else: the board reads the page's own title, description, picture and icon, and writes the entry for you.</p>
<form class="submit" method="get" action="${REPO}/issues/new" data-submit>
<input type="hidden" name="template" value="submit.yml">
<input type="hidden" name="title" value="">
<p class="field"><label for="link">The link</label>
<input id="link" name="url" type="url" required placeholder="https://" inputmode="url" autocomplete="url" spellcheck="false"></p>
<fieldset>
<legend>Category</legend>
${choices}
</fieldset>
<button class="button" type="submit">Submit the link</button>
</form>
<p class="note">Submit opens GitHub's own new-issue screen with the link, the title and the category already in it, so there is nothing to type there either. Press "Submit new issue" and you are done: a GitHub account is needed, and the pull request the board opens carries your handle.</p>
<p class="hint">Rather write the file by hand? The <a href="../guide/#adding">Guide</a> has the fields, the categories and the template.</p>
${feedbackBox("the form")}`,
  });
}

/**
 * What an entry is, for the person adding one and for the assistant they hand it to. The same rules
 * the build enforces, in the order a person meets them, and a prompt block they can copy rather
 * than retype: the block is plain text on the page, so it reads the same whether it is pasted into
 * an assistant or read by eye.
 * @param {{categories: any[], entries: any[]}} board
 * @param {string} addEntryUrl
 */
function guidePage(board, addEntryUrl) {
  const categories = board.categories
    .map(
      (category) =>
        `<tr><td><code>${escapeHtml(category.slug)}</code></td><td>${escapeHtml(category.description)}</td></tr>`,
    )
    .join("");
  const prompt = [
    "Add this link to semat, the board at https://vanipy.com/semat/ (repository: irvan-putra/semat).",
    "",
    "One link is one file: data/entries/<slug>.json, and the file name is the slug, lowercase letters, digits and dashes. If a file already names the same link, edit that file instead of adding another.",
    "",
    "The file has these fields, and nothing else:",
    '- "url": the link, https only.',
    '- "title": 1 to 80 characters.',
    '- "description": 1 to 400 characters, what it is. Optional: leave it out rather than invent one, and the row is drawn without it.',
    `- "category": one of ${board.categories.map((category) => category.slug).join(", ")}. This is a judgement, so say which you picked and why, and let the person agree.`,
    '- "uploader": a GitHub handle, letters, digits and single hyphens, 39 characters at most.',
    "",
    "There is no date field. The board dates an entry from the commit that added its file.",
    "",
    "Open a pull request against main rather than pushing to it, and say in the pull request what you checked. The checks run on the pull request and a wrong entry fails the build.",
  ].join("\n");
  return layout({
    base: "../",
    nav: counters(board, { base: "../", add: addEntryUrl }),
    title: "What an entry is: semat",
    description:
      "The shape of an entry file, the fields the build requires, and a prompt to hand your assistant.",
    body: `<h1>What an entry is</h1>
<p class="description">The quickest way in is the <a href="../add/">form</a>: one box for the link and one of the categories, and the board reads the rest from the page. This page is the file itself, for anyone who would rather write it by hand, and the rules both paths are held to.</p>
<p class="description">An entry is one file in <code>data/entries/</code>. The file name is the slug: lowercase letters, digits and dashes. One link is one entry, so if a file already names the same link, edit that file rather than adding a second one.</p>
<h2>The fields</h2>
<table class="fields">
<thead><tr><th>Field</th><th>What it holds</th></tr></thead>
<tbody>
<tr><td><code>url</code></td><td>The link. https only, with a host that has a dot.</td></tr>
<tr><td><code>title</code></td><td>1 to 80 characters.</td></tr>
<tr><td><code>description</code></td><td>Optional, 1 to 400 characters: what it is. The form does not ask for it: the board reads it from the page, and a page with none leaves it out.</td></tr>
<tr><td><code>category</code></td><td>One of the categories below. The list is read from <code>data/categories.json</code> when the page is built, so it is never out of date.</td></tr>
<tr><td><code>uploader</code></td><td>Your GitHub handle: letters, digits and single hyphens, not at either end, 39 at most.</td></tr>
</tbody>
</table>
<p>There is no date to fill in. The board dates an entry from the commit that added its file, so a later edit does not move the date.</p>
<h2>The categories</h2>
<table class="fields">
<thead><tr><th>Category</th><th>What goes there</th></tr></thead>
<tbody>${categories}</tbody>
</table>
<p>A category is a judgement rather than a fact. Pick one, and the pull request is where it gets agreed.</p>
<h2 id="adding">Adding one</h2>
<p><a class="button" href="../add/">Add a link</a></p>
<p>Paste the link, pick a category and press submit. GitHub asks you to sign in, then takes the link, the title and the category on its own new-issue screen, so there is nothing to type there. The title is the link itself, and the board replaces it with the page's own title when it writes the entry, along with the description, the picture and the icon. Then it opens a pull request with your handle on it.</p>
<p>Rather write the file by hand? Read <a href="${escapeHtml(`${REPO}/blob/main/CONTRIBUTING.md`)}">CONTRIBUTING.md</a> first: it says what a change here has to be, and it is the one document a pull request is held to. Then open the template in GitHub's editor; the button gives the file a name of its own, so two people never land on the same path.</p>
<p><a class="button" href="${escapeHtml(addEntryUrl)}" data-add-entry>Open the template in GitHub</a></p>
<p>What happens after that depends on your access, and GitHub decides it rather than this page. If you have write access to the repository, the editor saves the file straight to <code>main</code>: that is the owner's path, and it is a commit rather than a pull request. If you do not, GitHub forks the repository and opens a pull request for you, and the review and the checks happen there. Almost everyone takes the second path.</p>
<p>Either way, <code>npm run check</code> runs on the change: an entry that breaks a rule fails the build by name, and the site is not published until it passes.</p>
<h2>If your assistant is doing it</h2>
<p>Copy this and paste it with your link. It says the same rules the build enforces, so an assistant that follows it produces a file the checks accept.</p>
<div class="prompt">
<pre id="prompt-block" tabindex="0">${escapeHtml(prompt)}</pre>
<button type="button" class="button" data-copy="prompt-block">Copy</button>
</div>
${feedbackBox("the guide")}`,
  });
}

module.exports = {
  addEntryButton,
  assetUrl,
  assetVersion,
  addPage,
  categoriesPage,
  categoryPage,
  counters,
  entryPage,
  documentTitle,
  escapeHtml,
  formatDate,
  guidePage,
  unmergeBox,
  indexPage,
  peoplePage,
  personPage,
};
