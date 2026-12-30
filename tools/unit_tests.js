// The tests behind the 100% coverage gate: every rule the board's data has to pass, every page
// it renders, the two checks that read files, and the two scripts the page loads.
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");

const ROOT = path.join(__dirname, "..");
const addEntry = require("./lib/add-entry");
const board = require("./lib/board");
const checks = require("./lib/checks");
const pages = require("./lib/pages");
const cli = require("./lib/cli");
const site = require("./lib/site");

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "semat-"));
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value));
}

function entry(overrides) {
  return {
    url: "https://example.org/a",
    title: "An entry",
    description: "What it is.",
    category: "tools",
    uploader: "eka",
    added: "2026-12-30",
    ...overrides,
  };
}

function person(overrides) {
  return { name: "Eka", bio: "Says things.", links: {}, ...overrides };
}

function boardOf(overrides) {
  return {
    categories: [
      { slug: "tools", name: "Tools", description: "Things to try." },
      { slug: "reading", name: "Reading", description: "Long reads." },
    ],
    people: [{ handle: "eka", ...person() }],
    entries: [{ slug: "an-entry", ...entry() }],
    ...overrides,
  };
}

// A board on disk, for the checks that read files.
function boardDir(overrides) {
  const root = tempDir();
  const data = boardOf(overrides);
  writeJson(path.join(root, "data", "categories.json"), data.categories);
  for (const item of data.people) {
    const { handle, ...rest } = item;
    writeJson(path.join(root, "data", "people", `${handle}.json`), rest);
  }
  for (const item of data.entries) {
    const { slug, ...rest } = item;
    writeJson(path.join(root, "data", "entries", `${slug}.json`), rest);
  }
  writeJson(path.join(root, "package.json"), {
    repository: { url: "https://github.com/irvan-putra/semat.git" },
  });
  fs.mkdirSync(path.join(root, "data"), { recursive: true });
  fs.writeFileSync(
    path.join(root, "data", "entry-template.json"),
    JSON.stringify({ url: "https://PASTE-THE-LINK-HERE", title: "A title" }),
  );
  fs.mkdirSync(path.join(root, "site", "assets"), { recursive: true });
  for (const name of ["site.css", "feedback.js", "counts.js", "add-entry.js"]) {
    fs.writeFileSync(
      path.join(root, "site", "assets", name),
      "/* a fixture asset */\n",
    );
  }
  return root;
}

test("the repository's own board has no problem", () => {
  assert.deepEqual(board.validate(board.loadBoard(ROOT)), []);
});

test("loadBoard reads one file per entry and per person, slug from the name", () => {
  const loaded = board.loadBoard(boardDir());
  assert.deepEqual(
    loaded.people.map((item) => item.handle),
    ["eka"],
  );
  assert.deepEqual(
    loaded.entries.map((item) => item.slug),
    ["an-entry"],
  );
});

test("a link has to be https with a host that has a dot", () => {
  assert.equal(board.isHttpsUrl("https://example.org/a"), true);
  assert.equal(board.isHttpsUrl("http://example.org/a"), false);
  assert.equal(board.isHttpsUrl("https://localhost/a"), false);
  assert.equal(board.isHttpsUrl("https://"), false);
  assert.equal(board.isHttpsUrl(42), false);
});

test("a date has to be a real calendar day", () => {
  assert.equal(board.isDate("2026-12-30"), true);
  assert.equal(board.isDate("2026-02-31"), false);
  assert.equal(board.isDate("30-12-2026"), false);
  assert.equal(board.isDate(20261230), false);
});

test("byNewest puts the newest first and breaks a tie by slug", () => {
  const sorted = board.byNewest([
    { slug: "b", added: "2026-12-01" },
    { slug: "c", added: "2026-12-30" },
    { slug: "a", added: "2026-12-30" },
  ]);
  assert.deepEqual(
    sorted.map((item) => item.slug),
    ["a", "c", "b"],
  );
});

test("an unknown field is named", () => {
  const problems = board.validate(
    boardOf({ entries: [{ slug: "an-entry", ...entry(), colour: "red" }] }),
  );
  assert.deepEqual(problems, [
    'data/entries/an-entry.json: "colour" is not a field here',
  ]);
});

test("every required entry field is named when it is missing", () => {
  const problems = board.validate(boardOf({ entries: [{ slug: "an-entry" }] }));
  for (const key of [
    "added",
    "category",
    "description",
    "title",
    "uploader",
    "url",
  ]) {
    assert.ok(
      problems.includes(`data/entries/an-entry.json: "${key}" is required`),
      `expected a problem for ${key}`,
    );
  }
});

test("a bad entry is reported field by field", () => {
  const problems = board.validate(
    boardOf({
      entries: [
        {
          slug: "Not A Slug",
          title: "x".repeat(81),
          description: "",
          url: "ftp://example.org",
          category: "nope",
          uploader: "nobody",
          added: "yesterday",
          pinned: "yes",
        },
      ],
    }),
  );
  assert.deepEqual(problems, [
    "data/entries/Not A Slug.json: the file name is lowercase letters, digits and dashes",
    "data/entries/Not A Slug.json: the title is 1 to 80 characters",
    "data/entries/Not A Slug.json: the description is 1 to 400 characters",
    'data/entries/Not A Slug.json: "url" is not an https address',
    'data/entries/Not A Slug.json: "nope" is not a category in data/categories.json',
    'data/entries/Not A Slug.json: "added" is a date, as 2026-12-30',
    'data/entries/Not A Slug.json: "pinned" is true or false',
  ]);
});

test("the same link twice is refused", () => {
  const problems = board.validate(
    boardOf({
      entries: [
        { slug: "first", ...entry() },
        { slug: "second", ...entry() },
      ],
    }),
  );
  assert.deepEqual(problems, [
    "data/entries/second.json: this link is already on the board",
  ]);
});

test("a bad person is reported field by field", () => {
  const problems = board.validate(
    boardOf({
      people: [
        {
          handle: "Not A Handle",
          name: "",
          bio: "b".repeat(201),
          links: { ["x".repeat(31)]: "ftp://example.org" },
        },
      ],
      entries: [],
    }),
  );
  assert.deepEqual(problems, [
    "data/people/Not A Handle.json: the file name is lowercase letters, digits and dashes",
    "data/people/Not A Handle.json: the name is 1 to 60 characters",
    "data/people/Not A Handle.json: the bio is 1 to 200 characters",
    "data/people/Not A Handle.json: a link label is 1 to 30 characters",
    'data/people/Not A Handle.json: the link "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx" is not an https address',
  ]);
});

test("a person without a links field is fine", () => {
  assert.deepEqual(
    board.validate(
      boardOf({
        people: [{ handle: "eka", name: "Eka", bio: "Says things." }],
      }),
    ),
    [],
  );
});

test("a bad category is reported field by field", () => {
  const problems = board.validate(
    boardOf({
      categories: [
        { slug: "Not A Slug", name: "", description: "" },
        { slug: "Not A Slug", name: "Again", description: "Twice." },
      ],
      entries: [],
    }),
  );
  assert.deepEqual(problems, [
    "data/categories.json: Not A Slug: the slug is lowercase letters, digits and dashes",
    "data/categories.json: Not A Slug: the name is 1 to 40 characters",
    "data/categories.json: Not A Slug: the description is 1 to 160 characters",
    "data/categories.json: Not A Slug: the slug is lowercase letters, digits and dashes",
    "data/categories.json: Not A Slug: this slug is used twice",
  ]);
});

test("a person handle used twice is refused", () => {
  const problems = board.validate(
    boardOf({
      people: [
        { handle: "eka", ...person() },
        { handle: "eka", ...person() },
      ],
    }),
  );
  assert.deepEqual(problems, [
    "data/people/eka.json: this handle is used twice",
  ]);
});

test("escapeHtml covers the five characters that end an attribute", () => {
  assert.equal(
    pages.escapeHtml(`<a href="x">&'`),
    "&lt;a href=&quot;x&quot;&gt;&amp;&#39;",
  );
  assert.equal(pages.escapeHtml(7), "7");
});

test("formatDate writes the day out", () => {
  assert.equal(pages.formatDate("2026-12-30"), "30 December 2026");
});

test("the board counts what it holds", () => {
  assert.match(pages.counters(boardOf()), /<strong>1<\/strong> links/);
});

test("the three counts are links, and each one toggles back from its own list", () => {
  const data = boardOf();
  const onBoard = pages.counters(data);
  assert.match(onBoard, /href="#entries"><strong>1<\/strong> links/);
  assert.match(onBoard, /href="c\/"><strong>2<\/strong> categories/);
  assert.match(onBoard, /href="p\/"><strong>1<\/strong> people/);

  const onCategories = pages.counters(data, {
    base: "../",
    current: "categories",
  });
  assert.match(onCategories, /href="..\/"><strong>1<\/strong> links/);
  assert.match(onCategories, /href="..\/"><strong>2<\/strong> categories/);
  assert.match(onCategories, /href="..\/p\/"><strong>1<\/strong> people/);

  const onPeople = pages.counters(data, { base: "../../", current: "people" });
  assert.match(onPeople, /href="..\/..\/"><strong>1<\/strong> people/);
  assert.match(onPeople, /href="..\/..\/c\/"><strong>2<\/strong> categories/);
});

test("a count of none and a count of two both read correctly", () => {
  const empty = pages.categoriesPage(boardOf({ entries: [] }));
  assert.match(empty, /0 links/);
  const two = pages.categoriesPage(
    boardOf({
      entries: [
        { slug: "one", ...entry() },
        { slug: "two", ...entry({ url: "https://example.org/b" }) },
      ],
    }),
  );
  assert.match(two, /2 links/);
});

test("a person with no profile still gets a row on the people page", () => {
  const html = pages.peoplePage(
    boardOf({ people: [], entries: [{ slug: "an-entry", ...entry() }] }),
  );
  assert.match(html, /<a href="eka\/">eka<\/a>/);
  assert.doesNotMatch(html, /class="description"/);
});

test("the categories page lists every category with what is filed under it", () => {
  const html = pages.categoriesPage(boardOf());
  assert.match(html, /<h1>Categories<\/h1>/);
  assert.match(html, /<a href="tools\/">Tools<\/a>/);
  assert.match(html, /1 link</);
});

test("the people page lists everyone with what they posted", () => {
  const html = pages.peoplePage(boardOf());
  assert.match(html, /<h1>People<\/h1>/);
  assert.match(html, /<a href="eka\/">Eka<\/a>/);
  assert.match(html, /1 link</);
});

test("the board page shows the pinned entry, every category, and the counters", () => {
  const html = pages.indexPage(
    boardOf({
      entries: [
        { slug: "an-entry", ...entry({ pinned: true }) },
        {
          slug: "another",
          ...entry({ url: "https://example.org/b", category: "reading" }),
        },
      ],
    }),
    "https://github.com/irvan-putra/semat/new/main?filename=x",
  );
  assert.match(html, /Pinned/);
  assert.match(html, /class="pin"/);
  assert.match(html, /href="c\/reading\/"/);
  assert.match(html, /Feedback/);
});

test("a board with nothing pinned says nothing about pinning, and an empty category says so", () => {
  const html = pages.indexPage(boardOf(), "https://example.org/new");
  assert.doesNotMatch(html, /Pinned/);
  assert.match(html, /Nothing here yet\./);
});

test("a category page lists its entries", () => {
  const data = boardOf();
  const html = pages.categoryPage(data, data.categories[0]);
  assert.match(html, /<h1>Tools<\/h1>/);
  assert.match(html, /An entry/);
});

test("a person page shows the links they post and their own links", () => {
  const data = boardOf({
    people: [
      {
        handle: "eka",
        name: "Eka",
        bio: "Says things.",
        links: { GitHub: "https://github.com/eka" },
      },
    ],
  });
  const html = pages.personPage(data, data.people[0]);
  assert.match(html, /href="https:\/\/github.com\/eka"/);
  assert.match(html, /1 link posted/);
});

test("a person with no links of their own, and none posted, gets no link list and a zero", () => {
  const data = boardOf({ entries: [] });
  const html = pages.personPage(data, data.people[0]);
  assert.doesNotMatch(html, /class="elsewhere"/);
  assert.match(html, /0 links posted/);
  assert.match(html, /Nothing here yet\./);
});

test("an entry page carries the link, the counter line and the comment box", () => {
  const data = boardOf();
  const html = pages.entryPage(data, data.entries[0]);
  assert.match(html, /Open the link/);
  assert.match(html, /data-count-key="e\/an-entry" hidden/);
  assert.match(html, /data-count="clicks"/);
  assert.match(html, /data-goatcounter-click="\/e\/an-entry\/click"/);
  assert.match(html, /data-feedback/);
});

test("every page the board has is in the list", () => {
  const files = site.pageFiles(boardOf()).map((page) => page.file);
  assert.deepEqual(files, [
    "index.html",
    "c/index.html",
    "p/index.html",
    "c/tools/index.html",
    "c/reading/index.html",
    "p/eka/index.html",
    "e/an-entry/index.html",
  ]);
});

test("the build writes every page and copies the assets", () => {
  const root = boardDir();
  const outDir = path.join(root, "_site");
  const result = site.buildSite({ root, outDir });
  assert.deepEqual(result, { assets: 4, pages: 7 });
  assert.ok(fs.existsSync(path.join(outDir, "e", "an-entry", "index.html")));
  assert.ok(fs.existsSync(path.join(outDir, "assets", "site.css")));
});

test("a board with a problem is not built at all", () => {
  const root = boardDir({
    entries: [{ slug: "an-entry", ...entry({ url: "nope" }) }],
  });
  assert.throws(
    () => site.buildSite({ root, outDir: path.join(root, "_site") }),
    /the board cannot be built, 1 problem\(s\)/,
  );
});

test("the entry check counts files and reports nothing on a good board", () => {
  assert.deepEqual(checks.checkEntries(boardDir()), {
    entries: 1,
    problems: [],
  });
});

test("only another host or a mail address is external", () => {
  assert.equal(checks.isExternal("https://example.org"), true);
  assert.equal(checks.isExternal("http://example.org"), true);
  assert.equal(checks.isExternal("mailto:eka@example.org"), true);
  assert.equal(checks.isExternal("//example.org"), true);
  assert.equal(checks.isExternal("c/tools/"), false);
});

test("localLinks keeps the local ones and drops the rest", () => {
  const html =
    '<a href="c/tools/">x</a><a href="https://example.org">y</a><img src="assets/a.png">';
  assert.deepEqual(checks.localLinks(html), ["c/tools/", "assets/a.png"]);
});

test("htmlFiles walks the built pages", () => {
  const outDir = tempDir();
  fs.writeFileSync(path.join(outDir, "index.html"), "<p>a</p>");
  fs.mkdirSync(path.join(outDir, "e", "one"), { recursive: true });
  fs.writeFileSync(path.join(outDir, "e", "one", "index.html"), "<p>b</p>");
  fs.writeFileSync(path.join(outDir, "notes.txt"), "not a page");
  assert.deepEqual(checks.htmlFiles(outDir), [
    path.join(outDir, "e", "one", "index.html"),
    path.join(outDir, "index.html"),
  ]);
});

test("a broken local link is named, and a run that checked nothing fails", () => {
  const outDir = tempDir();
  fs.writeFileSync(path.join(outDir, "index.html"), '<a href="gone/">x</a>');
  assert.deepEqual(checks.checkSiteLinks(outDir).problems, [
    "index.html: gone/ does not resolve",
  ]);

  const empty = tempDir();
  fs.writeFileSync(path.join(empty, "index.html"), "<p>nothing to see</p>");
  assert.deepEqual(checks.checkSiteLinks(empty).problems, [
    "no local link was checked at all, which is a failure",
  ]);
});

test("the built site's own links all resolve", () => {
  const root = boardDir();
  const outDir = path.join(root, "_site");
  site.buildSite({ root, outDir });
  const result = checks.checkSiteLinks(outDir);
  assert.deepEqual(result.problems, []);
  assert.ok(result.checked > 0);
});

test("an entry naming someone with no profile still has a page, under their handle", () => {
  const data = boardOf({
    people: [],
    entries: [{ slug: "an-entry", ...entry() }],
  });
  assert.deepEqual(board.validate(data), []);
  assert.deepEqual(
    board.peopleOf(data).map((item) => item.handle),
    ["eka"],
  );
  const html = pages.personPage(data, board.peopleOf(data)[0]);
  assert.match(html, /<h1>eka<\/h1>/);
  assert.doesNotMatch(html, /class="note"/);
});

test("the board page carries the button that starts an entry", () => {
  const html = pages.indexPage(boardOf(), "https://example.org/new?x=1");
  assert.match(html, /Add an entry/);
  assert.match(html, /href="https:\/\/example.org\/new\?x=1"/);
});

test("the button's link is GitHub's new-file page for the entries directory", () => {
  const url = addEntry.newFileUrl(ROOT);
  const parsed = new URL(url);
  assert.equal(parsed.host, "github.com");
  assert.equal(parsed.pathname, "/irvan-putra/semat/new/main/data/entries");
  assert.equal(parsed.searchParams.get("filename"), "new-entry.json");
  assert.equal(parsed.searchParams.get("value"), addEntry.templateFor(ROOT));
  assert.equal(addEntry.targetPath(), "data/entries/new-entry.json");
});

test("the skeleton becomes a valid entry once its placeholders are replaced", () => {
  const skeleton = JSON.parse(addEntry.templateFor(ROOT));
  const filled = {
    ...skeleton,
    url: "https://example.org/something",
    title: "Something worth a look",
    description: "What it is, and why someone here would open it.",
    uploader: "someone-new",
    added: "2026-12-31",
  };
  const problems = board.validate(
    boardOf({
      entries: [{ slug: addEntry.FILE_NAME.replace(/\.json$/, ""), ...filled }],
      people: [],
    }),
  );
  assert.deepEqual(problems, []);
});

test("the skeleton says what to change in every field, and the file name is one the build takes", () => {
  const skeleton = JSON.parse(addEntry.templateFor(ROOT));
  assert.match(skeleton.url, /PASTE-THE-LINK-HERE/);
  assert.match(skeleton.uploader, /your-github-handle/);
  assert.match(skeleton.added, /YYYY-MM-DD/);
  assert.equal(addEntry.FILE_NAME, "new-entry.json");
  const slug = addEntry.FILE_NAME.replace(/\.json$/, "");
  assert.deepEqual(
    board.validate(
      boardOf({
        entries: [
          {
            slug,
            ...skeleton,
            url: "https://example.org/a",
            uploader: "eka",
            added: "2026-12-31",
          },
        ],
      }),
    ),
    [],
  );
});

// The two page scripts run in a browser, so the tests give them a document and read what they
// did with it. Loading them twice is how both sides of their own guard is covered: once with a
// document, once without.
function fakeDocument(options) {
  const appended = [];
  const opens = { textContent: "" };
  const clicks = { textContent: "" };
  const line = {
    hidden: true,
    getAttribute: () => "e/an-entry",
    querySelector: (selector) => {
      if (selector === '[data-count="opens"]') return opens;
      if (selector === '[data-count="clicks"]') return clicks;
      return null;
    },
  };
  const createElement = (tag) => {
    const node = { tagName: tag, attrs: {} };
    node.setAttribute = (key, value) => {
      node.attrs[key] = value;
    };
    return node;
  };
  return {
    appended,
    clicks,
    opens,
    line,
    createElement,
    body: { appendChild: (node) => appended.push(node) },
    querySelector: (selector) => {
      if (selector === "[data-feedback]") {
        return options.box
          ? { appendChild: (node) => appended.push(node) }
          : null;
      }
      if (selector === "[data-count-key]") return options.line ? line : null;
      return null;
    },
  };
}

function loadInBrowser(file, doc, fetcher) {
  const full = require.resolve(file);
  delete require.cache[full];
  const realFetch = global.fetch;
  // A page script that starts itself on load reads its counters straight away, so the fetch it
  // gets here answers locally: a unit test that reached goatcounter.com would fail with the
  // network rather than with the code.
  global.fetch =
    fetcher ||
    (() => Promise.resolve({ json: () => Promise.resolve({ count: "0" }) }));
  if (doc) global.document = doc;
  else delete global.document;
  try {
    require(full);
  } finally {
    global.fetch = realFetch;
    delete global.document;
  }
}

test("the button's file name is the day plus four random characters", () => {
  loadInBrowser(path.join(ROOT, "site", "assets", "add-entry.js"), null);
  const now = new Date("2026-12-30T10:00:00Z");
  assert.equal(
    global.sematAddEntry.nameFor(now, () => 0),
    "entry-2026-12-30-aaaa.json",
  );
  assert.equal(
    global.sematAddEntry.nameFor(now, () => 0.999),
    "entry-2026-12-30-9999.json",
  );
  assert.notEqual(
    global.sematAddEntry.nameFor(now, () => 0.1),
    global.sematAddEntry.nameFor(now, () => 0.9),
  );
});

test("a generated name is a slug the build takes, and the link keeps its path and skeleton", () => {
  const name = global.sematAddEntry.nameFor(
    new Date("2026-12-30T10:00:00Z"),
    () => 0.5,
  );
  const href = global.sematAddEntry.hrefFor(addEntry.newFileUrl(ROOT), name);
  const parsed = new URL(href);
  assert.equal(parsed.pathname, "/irvan-putra/semat/new/main/data/entries");
  assert.equal(parsed.searchParams.get("filename"), name);
  assert.equal(parsed.searchParams.get("value"), addEntry.templateFor(ROOT));
  assert.deepEqual(
    board.validate(
      boardOf({
        entries: [{ slug: name.replace(/\.json$/, ""), ...entry() }],
      }),
    ),
    [],
  );
});

test("the button is named on the page, and named again on every press", () => {
  const attrs = {
    href: "https://github.com/irvan-putra/semat/new/main/data/entries?filename=new-entry.json&value=x",
  };
  const listeners = [];
  const link = {
    getAttribute: (key) => attrs[key],
    setAttribute: (key, value) => {
      attrs[key] = value;
    },
    addEventListener: (type, handler) => listeners.push(handler),
    press: () => listeners.forEach((handler) => handler()),
  };
  const doc = { querySelector: () => link };
  const now = new Date("2026-12-30T10:00:00Z");
  let drawn = 0;
  const random = () => {
    drawn += 1;
    return drawn / 10;
  };
  const first = global.sematAddEntry.start(doc, now, random);
  assert.equal(
    attrs.href,
    global.sematAddEntry.hrefFor(
      "https://github.com/irvan-putra/semat/new/main/data/entries?filename=new-entry.json&value=x",
      first,
    ),
  );
  assert.match(first, /^entry-2026-12-30-[a-z0-9]{4}\.json$/);
  link.press();
  const second = new URL(attrs.href).searchParams.get("filename");
  assert.notEqual(second, first);
  assert.match(second, /^entry-2026-12-30-[a-z0-9]{4}\.json$/);
  assert.equal(
    global.sematAddEntry.start({ querySelector: () => null }, now, random),
    null,
  );
});

test("the add-entry script names the button on a page that has one, and does nothing without", () => {
  const attrs = {
    href: "https://github.com/irvan-putra/semat/new/main/data/entries?filename=new-entry.json&value=x",
  };
  const link = {
    getAttribute: (key) => attrs[key],
    setAttribute: (key, value) => {
      attrs[key] = value;
    },
    addEventListener: () => undefined,
  };
  loadInBrowser(path.join(ROOT, "site", "assets", "add-entry.js"), {
    querySelector: (selector) =>
      selector === "[data-add-entry]" ? link : null,
  });
  assert.match(
    new URL(attrs.href).searchParams.get("filename"),
    /^entry-\d{4}-\d{2}-\d{2}-[a-z0-9]{4}\.json$/,
  );
});

test("the comment box adds utterances, and adds nothing when there is nothing to add it to", () => {
  const doc = fakeDocument({ box: true });
  loadInBrowser(path.join(ROOT, "site", "assets", "feedback.js"), doc);
  const added = doc.appended[0];
  assert.equal(added.src, "https://utteranc.es/client.js");
  assert.equal(added.attrs.repo, "irvan-putra/semat");
  assert.equal(global.sematFeedback.mount(doc, { provider: "none" }), null);
  assert.equal(
    global.sematFeedback.mount(fakeDocument({ box: false }), {
      provider: "utterances",
    }),
    null,
  );
});

test("the page scripts load without a document, as a script with no page does", () => {
  loadInBrowser(path.join(ROOT, "site", "assets", "feedback.js"), null);
  assert.equal(typeof global.sematFeedback.mount, "function");
  loadInBrowser(path.join(ROOT, "site", "assets", "add-entry.js"), null);
  assert.equal(typeof global.sematAddEntry.nameFor, "function");
  loadInBrowser(path.join(ROOT, "site", "assets", "counts.js"), null);
  assert.equal(typeof global.sematCounts.mount, "function");
});

test("the counter stays hidden until a site code is set", () => {
  const doc = fakeDocument({ line: true });
  loadInBrowser(path.join(ROOT, "site", "assets", "counts.js"), null);
  assert.equal(global.sematCounts.config.code, "vanipy");
  assert.equal(global.sematCounts.mount(doc, { code: "" }, null), null);
  assert.equal(global.sematCounts.start(doc, global, { code: "" }), null);
  assert.equal(doc.line.hidden, true);
  assert.equal(doc.appended.length, 0);
});

test("the shipped config starts the counter as the page loads", async () => {
  const doc = fakeDocument({ line: true });
  const asked = [];
  loadInBrowser(path.join(ROOT, "site", "assets", "counts.js"), doc, (url) => {
    asked.push(url);
    return Promise.resolve({ json: () => Promise.resolve({ count: "4" }) });
  });
  assert.equal(
    doc.appended[0].attrs["data-goatcounter"],
    "https://vanipy.goatcounter.com/count",
  );
  assert.equal(global.goatcounter.path, "/e/an-entry/");
  await new Promise((ready) => setImmediate(ready));
  assert.deepEqual(asked, [
    "https://vanipy.goatcounter.com/counter/e/an-entry.json",
    "https://vanipy.goatcounter.com/counter/e/an-entry/click.json",
  ]);
  assert.equal(doc.opens.textContent, "4");
  assert.equal(doc.line.hidden, false);
});

test("a configured counter counts the visit on the entry's own path", () => {
  const doc = fakeDocument({ line: true });
  loadInBrowser(path.join(ROOT, "site", "assets", "counts.js"), null);
  const config = { code: "irvan", script: "https://gc.zgo.at/count.js" };
  const script = global.sematCounts.start(doc, global, config);
  assert.equal(script.src, "https://gc.zgo.at/count.js");
  assert.equal(
    script.attrs["data-goatcounter"],
    "https://irvan.goatcounter.com/count",
  );
  assert.equal(global.goatcounter.path, "/e/an-entry/");
  assert.equal(doc.appended.length, 1);
  assert.equal(
    global.sematCounts.start(fakeDocument({ line: false }), global, config),
    null,
  );
});

test("both numbers are read back and shown", async () => {
  const doc = fakeDocument({ line: true });
  loadInBrowser(path.join(ROOT, "site", "assets", "counts.js"), null);
  const asked = [];
  const doFetch = (url) => {
    asked.push(url);
    const count = url.endsWith("/click.json") ? "3" : "11";
    return Promise.resolve({ json: () => Promise.resolve({ count }) });
  };
  const counts = await global.sematCounts.mount(
    doc,
    { code: "irvan" },
    doFetch,
  );
  assert.deepEqual(counts, { clicks: 3, opens: 11 });
  assert.deepEqual(asked, [
    "https://irvan.goatcounter.com/counter/e/an-entry.json",
    "https://irvan.goatcounter.com/counter/e/an-entry/click.json",
  ]);
  assert.equal(doc.opens.textContent, "11");
  assert.equal(doc.clicks.textContent, "3");
  assert.equal(doc.line.hidden, false);
  assert.equal(
    global.sematCounts.mount(
      fakeDocument({ line: false }),
      { code: "irvan" },
      doFetch,
    ),
    null,
  );
});

test("a route that answers 404 with a valid body is a zero, not a failed read", async () => {
  // GoatCounter answers 404 with {"count":"0"} for a path nobody has hit yet. A new entry's page
  // must show 0 opens and 0 clicks: the first reader is exactly who the numbers are for, and a
  // check on the status code would hide the line until somebody had already clicked.
  const doc = fakeDocument({ line: true });
  loadInBrowser(path.join(ROOT, "site", "assets", "counts.js"), doc);
  const zero = () =>
    Promise.resolve({
      status: 404,
      json: () => Promise.resolve({ count_unique: "0", count: "0" }),
    });
  assert.deepEqual(
    await global.sematCounts.mount(doc, { code: "vanipy" }, zero),
    {
      clicks: 0,
      opens: 0,
    },
  );
  assert.equal(doc.opens.textContent, "0");
  assert.equal(doc.clicks.textContent, "0");
  assert.equal(doc.line.hidden, false);
});

test("a counter that cannot be read leaves the numbers hidden", async () => {
  const doc = fakeDocument({ line: true });
  loadInBrowser(path.join(ROOT, "site", "assets", "counts.js"), null);
  const off = () => Promise.reject(new Error("off"));
  assert.equal(
    await global.sematCounts.mount(doc, { code: "irvan" }, off),
    null,
  );
  assert.equal(doc.line.hidden, true);
  const half = (url) =>
    url.endsWith("/click.json")
      ? Promise.reject(new Error("off"))
      : Promise.resolve({ json: () => Promise.resolve({ count: "2" }) });
  assert.equal(
    await global.sematCounts.mount(doc, { code: "irvan" }, half),
    null,
  );
  assert.equal(doc.line.hidden, true);
});

test("each command says what it did, and fails when the board or a link is wrong", () => {
  const root = boardDir();
  const paths = { root, outDir: path.join(root, "_site") };
  const said = [];
  const out = {
    log: (line) => said.push(line),
    error: (line) => said.push(line),
  };
  assert.equal(cli.runBuild(paths, out), 0);
  assert.equal(cli.runLinks(paths, out), 0);
  assert.equal(cli.runEntries(paths, out), 0);
  assert.deepEqual(said, [
    "build: 7 pages and 4 assets in _site/",
    "links: 75 local links in 7 pages, 0 problem(s)",
    "entries: 1 files, 0 problem(s)",
  ]);

  const broken = boardDir({
    entries: [{ slug: "an-entry", ...entry({ url: "nope" }) }],
  });
  assert.equal(
    cli.runEntries({ root: broken, outDir: path.join(broken, "_site") }, out),
    1,
  );

  fs.appendFileSync(
    path.join(paths.outDir, "index.html"),
    '<a href="gone/">gone</a>',
  );
  assert.equal(cli.runLinks(paths, out), 1);
  assert.ok(said.includes("index.html: gone/ does not resolve"));
});

test("the three command files run a process of their own", () => {
  for (const name of ["build_site.js", "check_entries.js", "check_links.js"]) {
    const run = spawnSync(process.execPath, [path.join(ROOT, "tools", name)], {
      env: process.env,
    });
    assert.equal(run.status, 0, `${name} exited ${run.status}`);
  }
});
