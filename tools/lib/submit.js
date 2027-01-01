// Turning a submitted issue into an entry file.
//
// The person's whole job is pasting a link. The form page sends them to GitHub's own new-issue
// screen with the link and the category in it, and this module does the rest: it reads the page
// once, at submission, and writes the entry complete, so nothing is filled in later and nobody is
// asked for anything the page can answer itself.
//
// The reading is the repair pass's reading (`parsePage` from ./repair), not the repair pass
// itself: an entry is born with what the page says, and the repair stays the catch-up for a file
// written by hand or a page that could not be read on the day.
"use strict";

const fs = require("fs");
const path = require("path");

const {
  ENTRIES_DIR,
  GITHUB_HANDLE,
  isHttpsUrl,
  loadBoard,
} = require("./board");
const { freeName, parsePage, slugify } = require("./repair");

const SITE = "https://vanipy.com/semat";
// The title GitHub's issue form leaves on an issue: the template's own placeholder, or nothing.
// The form page fills the title from the link, so this is what a submission that did not come
// through that page carries, and it is refused rather than renamed.
const PLACEHOLDER_TITLE = /^\s*(\[link\])?\s*$/i;
// The entry rules, from tools/lib/board.js: a title is 1 to 80 characters and a description 1 to
// 400. A page whose title is longer than that is still the page's title, so it is cut rather than
// refused.
const MAX_TITLE = 80;
const MAX_DESCRIPTION = 400;

/**
 * The sections of an issue form's body. GitHub writes each field's label as a "###" heading with
 * the answer under it, so a reader keys on the label; the field's id is accepted too, because a
 * form that names a field by its id is the same answer.
 * @param {string} body
 * @returns {Map<string, string>} the answer to each heading, lowercased
 */
function sections(body) {
  const found = new Map();
  let heading = null;
  let answer = [];
  const keep = () => {
    if (heading !== null) found.set(heading, answer.join("\n").trim());
  };
  for (const line of String(body).split(/\r?\n/)) {
    const match = /^###\s+(.+?)\s*$/.exec(line);
    if (match === null) {
      if (heading !== null) answer.push(line);
      continue;
    }
    keep();
    heading = match[1].toLowerCase();
    answer = [];
  }
  keep();
  return found;
}

/**
 * Whether a title is the form's placeholder rather than one a person or the form page gave.
 * @param {string} title
 */
function isPlaceholderTitle(title) {
  return PLACEHOLDER_TITLE.test(String(title));
}

/**
 * The comment an issue with no title gets. Nothing is written and the issue stays open: a person
 * can fix the title, and the link has to be in the issue for a submission to be picked up.
 */
function untitledComment() {
  return `This issue arrived without a title, so nothing was written: submissions come from <${SITE}/add/>, and the link field still has to be filled for one to be picked up.
`;
}

/**
 * The link and the category a submission names, and what is wrong with them. Nothing is guessed:
 * a link that is not https, or a category that is not on the board, is a problem for a person to
 * see rather than something to repair by choosing for them.
 * @param {string} body
 * @param {string[]} categorySlugs
 */
function submission(body, categorySlugs) {
  const fields = sections(body);
  const url = (fields.get("link") ?? fields.get("url") ?? "").trim();
  const category = (fields.get("category") ?? "").trim();
  const problems = [];
  if (url === "") {
    problems.push("the link is empty");
  } else if (!isHttpsUrl(url)) {
    problems.push(`"${url}" is not an https address`);
  }
  if (!categorySlugs.includes(category)) {
    problems.push(`"${category}" is not one of ${categorySlugs.join(", ")}`);
  }
  return {
    asked: fields.has("link") || fields.has("url"),
    url,
    category,
    problems,
  };
}

const ELLIPSIS = "\u2026";

/**
 * A field of the page, cut to the length the entry rules allow.
 * @param {string} text
 * @param {number} max
 */
function clamp(text, max) {
  const trimmed = String(text).trim();
  if (trimmed.length <= max) return trimmed;
  // A cut that lands inside a word reads as a mistake rather than as a shortened description
  // (Irvan, 31 December 2026: the CORS entry ended "the actual re"). So the cut goes at the end
  // of the last whole sentence that fits, and failing that at the last whole word, and it says it
  // was cut with an ellipsis. The ellipsis counts against the limit, so the result never exceeds
  // what the entry rules allow.
  const room = max - ELLIPSIS.length;
  const head = trimmed.slice(0, room);
  const sentence = Math.max(
    head.lastIndexOf(". "),
    head.lastIndexOf("! "),
    head.lastIndexOf("? "),
  );
  if (sentence > 0) return head.slice(0, sentence + 1).trimEnd() + ELLIPSIS;
  const word = head.lastIndexOf(" ");
  if (word > 0) return head.slice(0, word).trimEnd() + ELLIPSIS;
  return head.trimEnd() + ELLIPSIS;
}

/**
 * The entry a submission becomes. The title is the page's, or the link itself when the page gives
 * none; the description is the page's, and is left out rather than invented; the image and the
 * icon are the page's own addresses, never copied into the repository. `fetched` is the day the
 * page was read, and it is written only when the read happened: an entry without it is one the
 * repair pass tries again.
 * @param {{url: string, category: string, author: string, page: any, today: string}} options
 */
function draftFor(options) {
  const fromPage =
    options.page === null ? "" : clamp(options.page.title, MAX_TITLE);
  const title = fromPage === "" ? clamp(options.url, MAX_TITLE) : fromPage;
  const entry = { url: options.url, title };
  if (options.page !== null && options.page.description !== "") {
    entry.description = clamp(options.page.description, MAX_DESCRIPTION);
  }
  entry.category = options.category;
  entry.uploader = options.author;
  if (options.page !== null && options.page.image !== "") {
    entry.image = options.page.image;
  }
  if (options.page !== null && options.page.favicon !== "") {
    entry.favicon = options.page.favicon;
  }
  if (options.page !== null) entry.fetched = options.today;
  return { entry, titleFrom: fromPage === "" ? "link" : "page" };
}

/**
 * The file name for the entry: the title as a slug, or the host and path when the title is the
 * link itself. A name already taken gets a number, so two people submitting the same words do not
 * land on one file.
 * @param {any} entry
 * @param {"page" | "link"} titleFrom
 * @param {Set<string>} taken
 */
function nameFor(entry, titleFrom, taken) {
  const parsed = new URL(entry.url);
  const fromLink = slugify(
    `${parsed.hostname.replace(/^www\./, "")}${parsed.pathname}`,
    "entry",
  );
  return freeName(
    titleFrom === "page" ? slugify(entry.title, fromLink) : fromLink,
    taken,
  );
}

/**
 * One page, once. A page that cannot be read is null, exactly as the repair pass reads it.
 * @param {string} url
 * @param {(url: string) => Promise<string | null>} fetchPage
 */
async function readPage(url, fetchPage) {
  const html = await fetchPage(url);
  return html === null ? null : parsePage(html, url);
}

/**
 * What the board says about the picture an entry carries, in the pull request's own words.
 * @param {any} entry
 */
function pictureLine(entry) {
  const what = [
    entry.image === undefined ? "" : "image",
    entry.favicon === undefined ? "" : "icon",
  ].filter((part) => part !== "");
  return what.length === 0
    ? "none: the page gives neither"
    : `the page's own ${what.join(" and ")}`;
}

/**
 * The comment a submission that cannot become an entry gets.
 * @param {string[]} problems
 */
function invalidComment(problems) {
  return `Nothing was opened for this issue:

${problems.map((problem) => `- ${problem}`).join("\n")}

A submission is one link that starts with \`https://\` and one of the four categories. Open a new submission with it fixed; this issue stays open for a person to look at.
`;
}

/**
 * The comment a link the board already carries gets.
 * @param {any} entry
 */
function duplicateComment(entry) {
  return `Already on the board: <${SITE}/entry/${entry.slug}/> (\`data/entries/${entry.slug}.json\`), posted by @${entry.uploader}. Nothing was opened for this issue, because one link is one entry.

If this is a different link, open a new submission with it.
`;
}

/**
 * The comment the issue gets once the entry is in a pull request.
 * @param {any} entry
 * @param {string} slug
 * @param {boolean} read
 */
function entryComment(entry, slug, read) {
  const page = read
    ? "The page was read once, at submission: its title, description, picture and icon are the entry's."
    : "The page could not be read, so the title is the link itself, and the repair pass reads it again after the merge.";
  return `The entry is written: \`data/entries/${slug}.json\`, titled "${entry.title}".

It publishes at <${SITE}/entry/${slug}/> when the pull request merges. ${page}
`;
}

/**
 * The pull request that carries the entry, in the words a reviewer needs: what came from the
 * issue, what came from the page, and what came from nowhere because the page could not be read.
 * @param {{entry: any, titleFrom: string, read: boolean, author: string, number: string}} options
 */
function prBody(options) {
  const { entry, titleFrom, read, author, number } = options;
  const description = read
    ? entry.description === undefined
      ? "none: the page gives none, so the entry has none"
      : "from the page"
    : "not read: the page could not be read, so the entry has none and the repair pass tries again after the merge";
  return `Closes #${number}.

The entry was written from this issue: the link and the category are the issue's, and everything else was read from the page once, when the issue was opened.

- link: ${entry.url}
- title: ${entry.title} (${titleFrom === "page" ? "from the page" : "the link itself, because the page could not be read"})
- description: ${description}
- picture: ${read ? pictureLine(entry) : "not read: the page could not be read"}
- category: ${entry.category}, chosen on the issue
- uploader: @${author}

\`npm run check\` runs on this branch, started by the workflow that opened this pull request, because a branch pushed with the workflow's own token does not start a workflow by itself. Nothing else in the repository was touched.
`;
}

/**
 * One submission, from the issue's body to the file on disk.
 * @param {{root: string, body: string, author: string, number: string, today: string, fetchPage: Function, write?: boolean}} options
 */
async function run(options) {
  // The title first, because it is the one thing the form page fills that the issue cannot tell
  // us about: a placeholder means the issue did not come through the form.
  if (options.title !== undefined && isPlaceholderTitle(options.title)) {
    return { status: "untitled", comment: untitledComment() };
  }
  const board = loadBoard(options.root);
  const categorySlugs = board.categories.map((category) => category.slug);
  const asked = submission(options.body, categorySlugs);
  if (!asked.asked) return { status: "ignored" };
  const problems = [...asked.problems];
  if (!GITHUB_HANDLE.test(String(options.author))) {
    problems.push(`"${options.author}" is not a GitHub handle`);
  }
  if (problems.length > 0) {
    return { status: "invalid", problems, comment: invalidComment(problems) };
  }
  const existing = board.entries.find((entry) => entry.url === asked.url);
  if (existing !== undefined) {
    return {
      status: "duplicate",
      existing: { slug: existing.slug, uploader: existing.uploader },
      comment: duplicateComment(existing),
    };
  }
  const page = await readPage(asked.url, options.fetchPage);
  const { entry, titleFrom } = draftFor({
    url: asked.url,
    category: asked.category,
    author: options.author,
    page,
    today: options.today,
  });
  const taken = new Set(board.entries.map((item) => item.slug));
  const slug = nameFor(entry, titleFrom, taken);
  const file = `${ENTRIES_DIR.split(path.sep).join("/")}/${slug}.json`;
  if (options.write !== false) {
    fs.writeFileSync(
      path.join(options.root, ENTRIES_DIR, `${slug}.json`),
      `${JSON.stringify(entry, null, 2)}\n`,
    );
  }
  const read = page !== null;
  return {
    status: "entry",
    slug,
    file,
    title: entry.title,
    titleFrom,
    read,
    comment: entryComment(entry, slug, read),
    prTitle: `feature: ${entry.title} (#${options.number})`,
    prBody: prBody({
      entry,
      titleFrom,
      read,
      author: options.author,
      number: options.number,
    }),
  };
}

/**
 * The value of one flag.
 * @param {string[]} argv
 * @param {string} flag
 */
function argument(argv, flag) {
  const at = argv.indexOf(flag);
  return at === -1 ? undefined : argv[at + 1];
}

/**
 * The four things the workflow says next, written where it can read them.
 * @param {string} dir
 * @param {any} result
 */
function writeOutputs(dir, result) {
  const summary = {
    status: result.status,
    slug: result.slug,
    file: result.file,
    title: result.title,
    titleFrom: result.titleFrom,
    read: result.read,
    problems: result.problems,
    existing: result.existing,
  };
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, "result.json"),
    `${JSON.stringify(summary, null, 2)}\n`,
  );
  if (result.comment !== undefined) {
    fs.writeFileSync(path.join(dir, "comment.md"), result.comment);
  }
  if (result.prTitle !== undefined) {
    fs.writeFileSync(path.join(dir, "pr-title.txt"), result.prTitle);
  }
  if (result.prBody !== undefined) {
    fs.writeFileSync(path.join(dir, "pr-body.md"), result.prBody);
  }
}

/**
 * The command the workflow runs. Every answer it can give is an answer rather than a failure: a
 * duplicate or a bad link is said on the issue, and the run stays green.
 * @param {{argv: string[], root: string, out: {log: Function}, fetchPage: Function, today: string}} options
 */
async function main(options) {
  const bodyFile = argument(options.argv, "--body-file");
  const author = argument(options.argv, "--author");
  const number = argument(options.argv, "--number");
  const title = argument(options.argv, "--title");
  const dir = argument(options.argv, "--out");
  if (bodyFile === undefined || author === undefined || number === undefined) {
    throw new Error(
      "usage: submit_issue.js --body-file FILE --author HANDLE --number N [--out DIR]",
    );
  }
  const result = await run({
    root: options.root,
    body: fs.readFileSync(bodyFile, "utf8"),
    author,
    number,
    title,
    today: options.today,
    fetchPage: options.fetchPage,
  });
  options.out.log(
    result.status === "entry"
      ? `entry: ${result.file}`
      : `${result.status}: nothing written`,
  );
  if (dir !== undefined) writeOutputs(dir, result);
  return 0;
}

module.exports = {
  argument,
  clamp,
  draftFor,
  duplicateComment,
  entryComment,
  invalidComment,
  isPlaceholderTitle,
  main,
  nameFor,
  pictureLine,
  prBody,
  readPage,
  run,
  sections,
  submission,
  untitledComment,
  writeOutputs,
};
