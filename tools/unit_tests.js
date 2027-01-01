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
const repair = require("./lib/repair");
const submit = require("./lib/submit");
const repairCli = require("./repair_entries");
const checks = require("./lib/checks");
const pages = require("./lib/pages");
const cli = require("./lib/cli");
const categories = require("./lib/categories");
const checkCategories = require("./check_categories");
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
  if (data.merges !== undefined) {
    writeJson(path.join(root, "data", "merges.json"), data.merges);
  }
  fs.mkdirSync(path.join(root, "data"), { recursive: true });
  fs.writeFileSync(
    path.join(root, "data", "entry-template.json"),
    JSON.stringify({ url: "https://PASTE-THE-LINK-HERE", title: "A title" }),
  );
  fs.mkdirSync(path.join(root, "site", "assets"), { recursive: true });
  for (const name of [
    "site.css",
    "feedback.js",
    "counts.js",
    "add-entry.js",
    "images.js",
    "copy.js",
    "submit.js",
    "shuffle.js",
    "youtube.js",
  ]) {
    fs.writeFileSync(
      path.join(root, "site", "assets", name),
      "/* a fixture asset */\n",
    );
  }
  return root;
}

test("a note after a line is read past, and a // inside a string is left alone", () => {
  const withNote = board.withoutNotes(
    '{"category": "tools",  // also: reading, events\n"title": "x"}',
  );
  assert.deepEqual(JSON.parse(withNote), { category: "tools", title: "x" });
  const inString = '{"url": "https://example.org/a//b", "title": "x // y"}';
  assert.deepEqual(JSON.parse(board.withoutNotes(inString)), {
    url: "https://example.org/a//b",
    title: "x // y",
  });
  const escaped = '{"title": "he said \\"hi\\" // not a note"}';
  assert.equal(
    JSON.parse(board.withoutNotes(escaped)).title,
    'he said "hi" // not a note',
  );
});

test("an entry file with a note on its category line loads, and its date comes from the commit", () => {
  const root = tempDir();
  fs.mkdirSync(path.join(root, "data", "entries"), { recursive: true });
  fs.writeFileSync(
    path.join(root, "data", "entries", "noted.json"),
    '{\n  "url": "https://example.org/a",\n  "title": "A thing",\n  "description": "What it is.",\n  "category": "tools",  // also: reading, events, community\n  "uploader": "eka"\n}\n',
  );
  fs.writeFileSync(
    path.join(root, "data", "categories.json"),
    JSON.stringify([{ slug: "tools", name: "Tools", description: "Things." }]),
  );
  fs.mkdirSync(path.join(root, "data", "people"), { recursive: true });
  const git = spawnSync("git", ["init", "-q"], { cwd: root });
  assert.equal(git.status, 0);
  spawnSync("git", ["add", "."], { cwd: root });
  spawnSync(
    "git",
    [
      "-c",
      "user.name=t",
      "-c",
      "user.email=t@example.org",
      "commit",
      "-qm",
      "add",
    ],
    { cwd: root },
  );
  const loaded = board.loadBoard(root);
  assert.equal(loaded.entries[0].category, "tools");
  assert.match(String(loaded.entries[0].added), /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(board.validate(loaded), []);
});

test("a file git has never seen is dated nothing, even in a repository with commits", () => {
  const root = tempDir();
  fs.mkdirSync(path.join(root, "data", "entries"), { recursive: true });
  fs.writeFileSync(
    path.join(root, "data", "categories.json"),
    JSON.stringify([{ slug: "tools", name: "Tools", description: "Things." }]),
  );
  fs.mkdirSync(path.join(root, "data", "people"), { recursive: true });
  assert.equal(spawnSync("git", ["init", "-q"], { cwd: root }).status, 0);
  fs.writeFileSync(path.join(root, "README.md"), "a board\n");
  spawnSync("git", ["add", "README.md"], { cwd: root });
  spawnSync(
    "git",
    [
      "-c",
      "user.name=t",
      "-c",
      "user.email=t@example.org",
      "commit",
      "-qm",
      "first",
    ],
    { cwd: root },
  );
  fs.writeFileSync(
    path.join(root, "data", "entries", "untracked.json"),
    JSON.stringify({
      url: "https://example.org/a",
      title: "A thing",
      description: "What it is.",
      category: "tools",
      uploader: "eka",
    }),
  );
  assert.equal(board.loadBoard(root).entries[0].added, undefined);
});

test("a shallow clone's boundary commit dates nothing, and another commit in it dates as usual", () => {
  const root = tempDir();
  fs.mkdirSync(path.join(root, "data", "entries"), { recursive: true });
  fs.writeFileSync(
    path.join(root, "data", "categories.json"),
    JSON.stringify([{ slug: "tools", name: "Tools", description: "Things." }]),
  );
  fs.mkdirSync(path.join(root, "data", "people"), { recursive: true });
  fs.writeFileSync(
    path.join(root, "data", "entries", "shallow.json"),
    JSON.stringify({
      url: "https://example.org/a",
      title: "A thing",
      description: "What it is.",
      category: "tools",
      uploader: "eka",
    }),
  );
  const git = (args) =>
    spawnSync(
      "git",
      ["-c", "user.name=t", "-c", "user.email=t@example.org", ...args],
      { cwd: root, encoding: "utf8" },
    );
  assert.equal(spawnSync("git", ["init", "-q"], { cwd: root }).status, 0);
  assert.equal(git(["add", "."]).status, 0);
  assert.equal(git(["commit", "-qm", "add"]).status, 0);
  const adding = git(["rev-parse", "HEAD"]).stdout.trim();
  assert.match(
    String(board.loadBoard(root).entries[0].added),
    /^\d{4}-\d{2}-\d{2}$/,
  );

  // A boundary commit that is not this file's: the history is short, but the date is still known.
  const record = path.join(root, ".git", "shallow");
  fs.writeFileSync(record, `${"0".repeat(40)}\n`);
  assert.match(
    String(board.loadBoard(root).entries[0].added),
    /^\d{4}-\d{2}-\d{2}$/,
  );

  // The file's own adding commit as the boundary: the date would be the clone's, so it is nothing.
  fs.writeFileSync(record, `${adding}\n`);
  assert.equal(board.loadBoard(root).entries[0].added, undefined);
});

test("a clone without the history dates nothing, and says so rather than guessing", () => {
  const root = tempDir();
  fs.mkdirSync(path.join(root, "data", "entries"), { recursive: true });
  fs.writeFileSync(
    path.join(root, "data", "entries", "lost.json"),
    JSON.stringify({
      url: "https://example.org/a",
      title: "A thing",
      description: "What it is.",
      category: "tools",
      uploader: "eka",
    }),
  );
  fs.writeFileSync(
    path.join(root, "data", "categories.json"),
    JSON.stringify([{ slug: "tools", name: "Tools", description: "Things." }]),
  );
  fs.mkdirSync(path.join(root, "data", "people"), { recursive: true });
  const loaded = board.loadBoard(root);
  assert.equal(loaded.entries[0].added, undefined);
  assert.deepEqual(board.validate(loaded), [
    "data/entries/lost.json: no date, and the commit that added this file is not in this clone; a checkout without the history cannot date an entry",
  ]);
});

test("a handle has to look like a GitHub handle", () => {
  for (const handle of ["eka", "irvan-putra", "a", "x".repeat(39), "A1-b2"]) {
    assert.deepEqual(
      board.validate(
        boardOf({
          entries: [{ slug: "an-entry", ...entry({ uploader: handle }) }],
        }),
      ),
      [],
      handle,
    );
  }
  for (const handle of [
    "-eka",
    "eka-",
    "ek--a",
    "x".repeat(40),
    "e k a",
    "eka!",
  ]) {
    assert.deepEqual(
      board.validate(
        boardOf({
          entries: [{ slug: "an-entry", ...entry({ uploader: handle }) }],
        }),
      ),
      [
        'data/entries/an-entry.json: "uploader" is a GitHub handle: letters, digits and single hyphens, not at either end, 39 at most',
      ],
      handle,
    );
  }
});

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

test("every required entry field is named when it is missing, and the date and description are not", () => {
  const problems = board.validate(boardOf({ entries: [{ slug: "an-entry" }] }));
  assert.ok(
    !problems.some((problem) => problem.includes('"description"')),
    "a description is not required: the form does not ask for one",
  );
  for (const key of ["category", "title", "uploader", "url"]) {
    assert.ok(
      problems.includes(`data/entries/an-entry.json: "${key}" is required`),
      `expected a problem for ${key}`,
    );
  }
  assert.ok(
    problems.includes(
      "data/entries/an-entry.json: no date, and the commit that added this file is not in this clone; a checkout without the history cannot date an entry",
    ),
    problems.join("\n"),
  );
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

test("an entry whose file says one slug and is named another is refused", () => {
  const root = boardDir({ entries: [{ slug: "first", ...entry() }] });
  // The loader takes the slug from the file name, so a file that declares one of its own is the
  // only way the two can disagree.
  writeJson(path.join(root, "data", "entries", "first.json"), {
    ...entry(),
    slug: "second",
  });
  assert.deepEqual(board.validate(board.loadBoard(root)), [
    'data/entries/first.json: the file declares "slug": "second", and the page is at the file\'s name, so the two have to be the same',
  ]);
});

test("two entries naming the same link are refused, and the repair still names the pair", async () => {
  const root = boardDir({
    entries: [
      { slug: "first", ...entry() },
      { slug: "second", ...entry({ added: "2026-12-31" }) },
    ],
  });
  assert.deepEqual(board.validate(board.loadBoard(root)), [
    "data/entries/second.json: names the same link as data/entries/first.json; one link is one entry",
  ]);
  const repaired = await repair.repairNames({
    root,
    fetchPage: async () => null,
    write: true,
  });
  assert.deepEqual(repaired.renames, []);
  assert.deepEqual(repaired.duplicates, [
    {
      file: "data/entries/second.json",
      why: "names the same link as data/entries/first.json",
    },
  ]);
  assert.deepEqual(fs.readdirSync(path.join(root, "data", "entries")).sort(), [
    "first.json",
    "second.json",
  ]);

  const sameDay = boardDir({
    entries: [
      { slug: "alpha", ...entry() },
      { slug: "beta", ...entry() },
    ],
  });
  const tied = await repair.repairNames({
    root: sameDay,
    fetchPage: async () => null,
    write: false,
  });
  assert.deepEqual(tied.duplicates, [
    {
      file: "data/entries/beta.json",
      why: "names the same link as data/entries/alpha.json",
    },
  ]);
});

test("a name is a title in lowercase, and a taken name gets a number", () => {
  assert.equal(
    repair.slugify("Build Club Indonesia links!", "x"),
    "build-club-indonesia-links",
  );
  assert.equal(repair.slugify("!!!", "entry-1"), "entry-1");
  assert.equal(repair.slugify("a".repeat(60), "x"), "a".repeat(40));
  assert.equal(repair.freeName("a", new Set()), "a");
  assert.equal(repair.freeName("a", new Set(["a", "a-2"])), "a-3");
});

test("a restore whose link the board already has is not written, and the board still builds", async () => {
  const root = boardDir({ entries: [{ slug: "kept", ...entry() }] });
  // The overwritten file named the same link as the entry that replaced it: restoring it would
  // put one link on the board twice, which the board now refuses.
  const previous = JSON.stringify(entry({ title: "The one that was there" }));
  const git = (args) =>
    args[0] === "diff" ? "M\tdata/entries/kept.json\n" : previous;
  const repaired = await repair.repairNames({
    root,
    before: "abc123",
    git,
    fetchPage: async () => null,
    write: true,
  });
  assert.deepEqual(repaired.renames, [
    {
      from: "data/entries/kept.json",
      to: null,
      why: "names a link the board already has, so it was not restored",
    },
  ]);
  assert.deepEqual(fs.readdirSync(path.join(root, "data", "entries")), [
    "kept.json",
  ]);
  assert.deepEqual(board.validate(board.loadBoard(root)), []);
  site.buildSite({ root, outDir: path.join(root, "_site") });
});

test("an entry a pull request overwrote comes back under a name of its own", async () => {
  const root = boardDir({ entries: [{ slug: "kept", ...entry() }] });
  const previous = JSON.stringify(
    entry({ title: "The one that was there", url: "https://example.org/old" }),
  );
  const asked = [];
  const git = (args) => {
    asked.push(args.join(" "));
    return args[0] === "diff"
      ? "M\tdata/entries/kept.json\nA\tdata/entries/new.json\n"
      : previous;
  };
  const repaired = await repair.repairNames({
    root,
    before: "abc123",
    git,
    fetchPage: async () => null,
    write: true,
  });
  assert.deepEqual(repaired.renames, [
    {
      from: "data/entries/kept.json",
      to: `data/entries${path.sep}the-one-that-was-there.json`,
      why: "was overwritten by a pull request that reused its name",
    },
  ]);
  assert.equal(
    fs.readFileSync(
      path.join(root, "data", "entries", "the-one-that-was-there.json"),
      "utf8",
    ),
    previous,
  );
  assert.deepEqual(asked, [
    "diff --name-status abc123 HEAD -- data/entries",
    "show abc123:data/entries/kept.json",
  ]);
});

test("without --write the repair says what it would do and changes nothing", async () => {
  const root = boardDir({
    entries: [
      { slug: "first", ...entry() },
      { slug: "second", ...entry({ added: "2026-12-31" }) },
    ],
  });
  const repaired = await repair.repairNames({
    root,
    fetchPage: async () => null,
    write: false,
  });
  assert.equal(repaired.duplicates.length, 1);
  assert.deepEqual(fs.readdirSync(path.join(root, "data", "entries")).sort(), [
    "first.json",
    "second.json",
  ]);
});

// A board whose one entry still carries the template's placeholders, and a page for it to read.
function placeholderBoard() {
  const root = tempDir();
  const data = boardOf({
    entries: [
      {
        slug: "a-link",
        url: "https://example.org/a",
        title: "A few words on what it is",
        description:
          "One or two sentences: what it is, and why someone here would open it.",
        category: "tools",
        uploader: "eka",
        added: "2026-12-30",
      },
    ],
  });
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
    JSON.stringify(
      {
        url: "https://PASTE-THE-LINK-HERE",
        title: "A few words on what it is",
        description:
          "One or two sentences: what it is, and why someone here would open it.",
      },
      null,
      2,
    ),
  );
  return root;
}

test("a page's title, description, image and icon are taken into the entry", async () => {
  const root = placeholderBoard();
  const page = await repair.fillFromPage({
    root,
    fetchPage: async () =>
      '<title>A &amp; B</title><meta name="description" content="Short one"><meta property="og:image" content="/card.png"><link rel="icon" href="/favicon.ico">',
    write: true,
    today: "2026-12-31",
  });
  assert.deepEqual(page.filled, [
    {
      file: "a-link.json",
      why: "title, description, image, favicon taken from the page",
      wrote: true,
    },
  ]);
  assert.equal(page.left, 0);
  const written = JSON.parse(
    fs.readFileSync(path.join(root, "data", "entries", "a-link.json"), "utf8"),
  );
  assert.equal(written.title, "A & B");
  assert.equal(written.description, "Short one");
  assert.equal(written.image, "https://example.org/card.png");
  assert.equal(written.favicon, "https://example.org/favicon.ico");
  assert.equal(written.fetched, "2026-12-31");
  assert.equal(written.uploader, "eka");
});

test("an entry that carries one placeholder is fetched for the other", async () => {
  const root = placeholderBoard();
  const file = path.join(root, "data", "entries", "a-link.json");
  const entryNow = JSON.parse(fs.readFileSync(file, "utf8"));
  entryNow.title = "A title somebody wrote";
  fs.writeFileSync(file, JSON.stringify(entryNow));

  const filled = await repair.fillFromPage({
    root,
    fetchPage: async () =>
      '<title>From the page</title><meta name="description" content="And a description">',
    write: true,
    today: "2026-12-31",
  });
  assert.deepEqual(filled.filled, [
    {
      file: "a-link.json",
      why: "description taken from the page",
      wrote: true,
    },
  ]);
  const written = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.equal(written.title, "A title somebody wrote");
  assert.equal(written.description, "And a description");
});

test("a fill writes the entry, not what the loader worked out about it", async () => {
  const root = placeholderBoard();
  const file = path.join(root, "data", "entries", "a-link.json");
  await repair.fillFromPage({
    root,
    fetchPage: async () =>
      '<title>From the page</title><meta name="description" content="And a description"><meta property="og:image" content="https://example.org/i.png"><link rel="icon" href="/favicon.ico">',
    write: true,
    today: "2026-12-31",
  });
  const written = JSON.parse(fs.readFileSync(file, "utf8"));
  // What the page gave, and the date it was read: those belong to the entry.
  assert.equal(written.image, "https://example.org/i.png");
  assert.equal(written.favicon, "https://example.org/favicon.ico");
  assert.equal(written.fetched, "2026-12-31");
  // What the loader worked out: the file's own name, the slug, and the date git supplies. A copy
  // of those in the file goes stale, and the build ignores a typed date anyway.
  assert.equal(written.fileSlug, undefined);
  assert.equal(written.slug, undefined);
  assert.equal(written.added, undefined);
  // And the board still reads it back as the same entry.
  const reread = board
    .loadBoard(root)
    .entries.find((item) => item.slug === "a-link");
  assert.equal(reread.image, "https://example.org/i.png");
  assert.equal(reread.favicon, "https://example.org/favicon.ico");
});

test("a page that gives nothing leaves the entry plain, and is not read again", async () => {
  const root = placeholderBoard();
  const page = await repair.fillFromPage({
    root,
    fetchPage: async () => "<p>no head at all</p>",
    write: true,
    today: "2026-12-31",
  });
  assert.deepEqual(page.filled, [
    {
      file: "a-link.json",
      why: "nothing taken: the page gave nothing the entry did not already have",
      wrote: true,
    },
  ]);
  const written = JSON.parse(
    fs.readFileSync(path.join(root, "data", "entries", "a-link.json"), "utf8"),
  );
  assert.equal(written.title, "A few words on what it is");
  assert.equal(written.image, undefined);
  assert.equal(written.fetched, "2026-12-31");

  let asked = 0;
  const again = await repair.fillFromPage({
    root,
    fetchPage: async () => {
      asked += 1;
      return "<title>Not again</title>";
    },
    write: true,
    today: "2027-01-01",
  });
  assert.deepEqual(again.filled, []);
  assert.equal(asked, 0);
});

test("without --write the fill says what it would take and leaves the entry alone", async () => {
  const root = placeholderBoard();
  const filled = await repair.fillFromPage({
    root,
    fetchPage: async () =>
      '<title>From the page</title><meta property="og:image" content="https://example.org/i.png">',
    write: false,
    today: "2026-12-31",
  });
  assert.deepEqual(filled.filled, [
    { file: "a-link.json", why: "title, image taken from the page" },
  ]);
  const written = JSON.parse(
    fs.readFileSync(path.join(root, "data", "entries", "a-link.json"), "utf8"),
  );
  assert.equal(written.title, "A few words on what it is");
  assert.equal(written.fetched, undefined);
});

test("a page that cannot be read is tried again next time", async () => {
  const root = placeholderBoard();
  const page = await repair.fillFromPage({
    root,
    fetchPage: async () => null,
    write: true,
    today: "2026-12-31",
  });
  assert.deepEqual(page.filled, [
    {
      file: "a-link.json",
      why: "the page could not be read, so it is tried again next time",
    },
  ]);
  const written = JSON.parse(
    fs.readFileSync(path.join(root, "data", "entries", "a-link.json"), "utf8"),
  );
  assert.equal(written.title, "A few words on what it is");
  assert.equal(written.fetched, undefined);
});

test("one run reads five pages, oldest first, and leaves the rest for the next run", async () => {
  const entries = [];
  for (let day = 1; day <= 7; day += 1) {
    entries.push({
      slug: `e${day}`,
      ...entry({
        added: `2026-12-0${day}`,
        url: `https://example.org/${day}`,
      }),
    });
  }
  const root = boardDir({ entries });
  const asked = [];
  const filled = await repair.fillFromPage({
    root,
    fetchPage: async (url) => {
      asked.push(url);
      return "<title>From the page</title>";
    },
    write: false,
    today: "2026-12-31",
  });
  assert.deepEqual(asked, [
    "https://example.org/1",
    "https://example.org/2",
    "https://example.org/3",
    "https://example.org/4",
    "https://example.org/5",
  ]);
  assert.equal(filled.filled.length, 5);
  assert.equal(filled.left, 2);

  const two = await repair.fillFromPage({
    root,
    fetchPage: async () => null,
    write: false,
    today: "2026-12-31",
    limit: 2,
  });
  assert.equal(two.filled.length, 2);
  assert.equal(two.left, 5);
});

test("the repair command says how many entries it left for the next run", async () => {
  const board = (count) => {
    const entries = [];
    for (let day = 1; day <= count; day += 1) {
      entries.push({
        slug: `e${day}`,
        ...entry({
          added: `2026-12-0${day}`,
          url: `https://example.org/${day}`,
        }),
      });
    }
    return boardDir({ entries });
  };

  const seven = [];
  await repairCli.main({
    argv: [],
    root: board(7),
    out: { log: (line) => seven.push(line) },
    git: () => "",
    fetchPage: async () => "<title>From the page</title>",
  });
  assert.ok(
    seven.includes(
      "2 entries left for the next run: one run reads 5 pages at most",
    ),
    seven.join("\n"),
  );

  const six = [];
  await repairCli.main({
    argv: [],
    root: board(6),
    out: { log: (line) => six.push(line) },
    git: () => "",
    fetchPage: async () => "<title>From the page</title>",
  });
  assert.ok(
    six.includes(
      "1 entry left for the next run: one run reads 5 pages at most",
    ),
    six.join("\n"),
  );
});

test("an image somebody gave the entry is never replaced by the page's", async () => {
  const root = boardDir({
    entries: [
      {
        slug: "own",
        ...entry({
          image: "https://example.org/mine.png",
          favicon: "https://example.org/mine.ico",
        }),
      },
    ],
  });
  const filled = await repair.fillFromPage({
    root,
    fetchPage: async () =>
      '<meta property="og:image" content="https://example.org/theirs.png"><link rel="icon" href="https://example.org/theirs.ico">',
    write: true,
    today: "2026-12-31",
  });
  assert.deepEqual(filled.filled, [
    {
      file: "own.json",
      why: "nothing taken: the page gave nothing the entry did not already have",
      wrote: true,
    },
  ]);
  const written = JSON.parse(
    fs.readFileSync(path.join(root, "data", "entries", "own.json"), "utf8"),
  );
  assert.equal(written.image, "https://example.org/mine.png");
  assert.equal(written.favicon, "https://example.org/mine.ico");
  assert.equal(written.fetched, "2026-12-31");
});

test("a page's preview image and icon are read, and a relative path is resolved against the page", () => {
  assert.deepEqual(
    repair.parsePage(
      '<meta property="og:image" content="card.png"><link rel="icon" href="//cdn.example.org/i.png">',
      "https://example.org/read/this",
    ),
    {
      title: "",
      description: "",
      image: "https://example.org/read/card.png",
      favicon: "https://cdn.example.org/i.png",
    },
  );
  assert.deepEqual(
    repair.parsePage(
      '<meta content="https://example.org/tw.png" name="twitter:image">',
      "https://example.org/",
    ),
    {
      title: "",
      description: "",
      image: "https://example.org/tw.png",
      favicon: "",
    },
  );
  assert.equal(
    repair.parsePage(
      '<meta property="og:image" content="http://example.org/i.png">',
      "https://example.org/",
    ).image,
    "",
  );
  assert.equal(
    repair.parsePage('<meta property="og:image" content="/i.png">').image,
    "",
  );
  assert.equal(
    repair.parsePage('<link rel="stylesheet" href="/a.css">').favicon,
    "",
  );
  assert.equal(repair.parsePage('<link rel="icon" sizes="any">').favicon, "");
  assert.deepEqual(repair.parsePage('<meta charset="utf-8">'), {
    title: "",
    description: "",
    image: "",
    favicon: "",
  });
});

test("a page's description is also read from og:description, and entities are decoded", () => {
  assert.deepEqual(
    repair.parsePage(
      '<title> T </title><meta property="og:description" content="From og">',
    ),
    { title: "T", description: "From og", image: "", favicon: "" },
  );
  assert.deepEqual(
    repair.parsePage(
      '<title>B &lt;i&gt;</title><meta content="Second" name="description">',
    ),
    { title: "B <i>", description: "Second", image: "", favicon: "" },
  );
  assert.deepEqual(repair.parsePage("<p>nothing</p>"), {
    title: "",
    description: "",
    image: "",
    favicon: "",
  });
  assert.deepEqual(
    repair.parsePage(
      '<title>A &amp; B &bogus; C</title><meta name="description" content="d">',
    ),
    { title: "A & B &bogus; C", description: "d", image: "", favicon: "" },
  );
});

test("the repair command reads its arguments, and says what it changed", async () => {
  const root = placeholderBoard();
  const said = [];
  const out = { log: (line) => said.push(line) };
  const changes = await repairCli.main({
    argv: ["--write"],
    root,
    out,
    git: () => "",
    fetchPage: async () => "<title>From the page</title>",
  });
  assert.equal(changes, 1);
  assert.ok(said.includes("a-link.json: title taken from the page"));
  assert.ok(said.includes("1 change(s), 0 duplicate link(s)"));

  const dry = [];
  assert.equal(
    await repairCli.main({
      argv: ["--before", "0".repeat(40)],
      root,
      out: { log: (line) => dry.push(line) },
      git: () => "",
      fetchPage: async () => null,
    }),
    0,
  );
  assert.ok(
    dry.includes(
      "0 change(s) (nothing written: pass --write), 0 duplicate link(s)",
    ),
  );
});

test("one page is fetched once, and a page that refuses the request is null", async () => {
  const http = require("node:http");
  const server = http.createServer((request, response) => {
    response.writeHead(200, { "content-type": "text/html" });
    response.end("<title>Served here</title>");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  assert.equal(
    await repairCli.fetchPage(`http://127.0.0.1:${port}/`),
    "<title>Served here</title>",
  );
  await new Promise((resolve) => server.close(resolve));
  assert.equal(await repairCli.fetchPage(`http://127.0.0.1:${port}/`), null);
  assert.equal(await repairCli.fetchPage("http://127.0.0.1:1/"), null);
});

test("a page that answers with an error is null, not its error page", async () => {
  const http = require("node:http");
  const server = http.createServer((request, response) => {
    response.writeHead(404, { "content-type": "text/html" });
    response.end("<title>Not found</title>");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  assert.equal(await repairCli.fetchPage(`http://127.0.0.1:${port}/`), null);
  await new Promise((resolve) => server.close(resolve));
});

test("the git reader asks git, in this repository", () => {
  assert.match(repairCli.git(["rev-parse", "HEAD"]), /^[0-9a-f]{40}\n$/);
});
test("an entry's image, icon and the date its page was read are checked", () => {
  assert.deepEqual(
    board.validate(
      boardOf({
        entries: [
          {
            slug: "read",
            ...entry({
              image: "https://example.org/i.png",
              favicon: "https://example.org/f.ico",
              fetched: "2026-12-31",
            }),
          },
        ],
      }),
    ),
    [],
  );
  assert.deepEqual(
    board.validate(
      boardOf({
        entries: [
          {
            slug: "bad",
            ...entry({
              image: "http://example.org/i.png",
              favicon: "not a url",
              fetched: "31 December 2026",
            }),
          },
        ],
      }),
    ),
    [
      'data/entries/bad.json: "image" is not an https address',
      'data/entries/bad.json: "favicon" is not an https address',
      'data/entries/bad.json: "fetched" is the date the page was read',
    ],
  );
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

test("a profile whose GitHub link names another handle is refused", () => {
  // The people page lists a profile under its file name and an entry under its uploader, so a
  // profile keyed "irvan" whose GitHub link is github.com/irvan-putra is one person written twice.
  const wrong = board.validate(
    boardOf({
      people: [
        {
          handle: "irvan",
          ...person({
            name: "Irvan Putra",
            links: { GitHub: "https://github.com/irvan-putra/" },
          }),
        },
      ],
    }),
  );
  assert.deepEqual(wrong, [
    'data/people/irvan.json: the GitHub link names "irvan-putra", so this profile belongs to that handle rather than "irvan"',
  ]);
  const right = board.validate(
    boardOf({
      people: [
        {
          handle: "irvan-putra",
          ...person({
            name: "Irvan Putra",
            links: { GitHub: "https://github.com/irvan-putra" },
          }),
        },
      ],
    }),
  );
  assert.deepEqual(right, []);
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

test("the counts alone, with no page named and no url, still read and still pluralise", () => {
  assert.match(pages.counters(boardOf()), /1 link/);
  const two = boardOf({
    entries: [
      { slug: "an-entry", ...entry() },
      { slug: "another", ...entry({ url: "https://example.org/b" }) },
    ],
  });
  assert.match(pages.counters(two), /2 links/);
  const crowd = boardOf({
    people: [
      { handle: "eka", ...person() },
      { handle: "irvan", ...person({ name: "Irvan" }) },
    ],
  });
  assert.match(pages.counters(crowd), /2 people/);
});

test("the header carries the three counts and the button, and a count is plain on its own page", () => {
  const data = boardOf();
  const board = pages.indexPage(data, "https://example.org/new");
  const head = board.slice(
    board.indexOf("<header"),
    board.indexOf("</header>"),
  );
  assert.match(head, /<span class="here">1 link<\/span>/);
  assert.match(head, /<a href="category\/">2 categories<\/a>/);
  assert.match(head, /<a href="person\/">1 person<\/a>/);
  assert.match(
    head,
    /class="button" href="add\/" aria-label="Add a link">\+<\/a>/,
  );

  const categories = pages.categoriesPage(data, "https://example.org/new");
  const categoriesHead = categories.slice(
    categories.indexOf("<header"),
    categories.indexOf("</header>"),
  );
  assert.match(categoriesHead, /<a href="..\/">1 link<\/a>/);
  assert.match(categoriesHead, /<span class="here">2 categories<\/span>/);
  assert.match(categoriesHead, /<a href="..\/person\/">1 person<\/a>/);

  const people = pages.peoplePage(data, "https://example.org/new");
  const peopleHead = people.slice(
    people.indexOf("<header"),
    people.indexOf("</header>"),
  );
  assert.match(peopleHead, /<a href="..\/">1 link<\/a>/);
  assert.match(peopleHead, /<a href="..\/category\/">2 categories<\/a>/);
  assert.match(peopleHead, /<span class="here">1 person<\/span>/);
});

test("every page carries the button when the url is known, and the counts alone when it is not", () => {
  const data = boardOf();
  const url = "https://example.org/new";
  for (const page of [
    pages.categoriesPage(data, url),
    pages.peoplePage(data, url),
    pages.categoryPage(data, data.categories[0], url),
    pages.personPage(data, data.people[0], url),
    pages.entryPage(data, data.entries[0], url),
  ]) {
    assert.match(page, /aria-label="Add a link">\+<\/a>/);
  }
  const withoutUrl = pages.categoriesPage(data);
  assert.match(withoutUrl, /<div class="tally">/);
  assert.doesNotMatch(withoutUrl, /data-add-entry/);
});

test("the header has no tagline, and the page head keeps its description", () => {
  const html = pages.indexPage(boardOf(), "https://example.org/new");
  assert.doesNotMatch(html, /kept where the chat cannot bury them/);
  assert.match(html, /<meta name="description" content="[^"]+">/);
});

test("the categories page lists every category with what is filed under it", () => {
  const html = pages.categoriesPage(boardOf());
  assert.match(html, /<h1>Categories<\/h1>/);
  assert.match(html, /<a href="tools\/">Tools<\/a>/);
  assert.match(html, /1 link</);
});

test("a person with no profile still gets a row on the people page", () => {
  const html = pages.peoplePage(
    boardOf({ people: [], entries: [{ slug: "an-entry", ...entry() }] }),
  );
  assert.match(html, /<a href="eka\/">eka<\/a>/);
  assert.doesNotMatch(html, /class="description"/);
});

test("a person who has posted nothing is still listed, with a zero", () => {
  const html = pages.peoplePage(
    boardOf({
      entries: [],
      people: [{ handle: "eka", ...person() }],
    }),
  );
  assert.match(html, /0 links/);
});

test("the people page lists everyone with what they posted", () => {
  const html = pages.peoplePage(boardOf());
  assert.match(html, /<h1>People<\/h1>/);
  assert.match(html, /<a href="eka\/">Eka<\/a>/);
  assert.match(html, /1 link</);
});

test("a row carries the page's icon and site, and the thumbnail is on the entry's own page", () => {
  const withImages = boardOf({
    entries: [
      {
        slug: "with-image",
        ...entry({
          url: "https://www.example.org/a",
          image: "https://example.org/card.png",
          favicon: "https://example.org/i.png",
        }),
      },
    ],
  });
  const list = pages.indexPage(withImages, "https://github.com/new");
  assert.match(
    list,
    /<img class="favicon" src="https:\/\/example\.org\/i\.png" alt="" width="16" height="16" data-drop-if-broken>/,
  );
  assert.match(list, /<span class="where">/);
  assert.match(list, /example\.org<\/span>/);
  assert.doesNotMatch(list, /class="thumb"/);

  const page = pages.entryPage(withImages, withImages.entries[0]);
  assert.match(
    page,
    /<img class="thumb wide" src="https:\/\/example\.org\/card\.png" alt="" loading="lazy" data-drop-if-broken>/,
  );

  const plain = boardOf();
  const plainList = pages.indexPage(plain, "https://github.com/new");
  assert.doesNotMatch(plainList, /class="favicon"/);
  assert.match(plainList, /example\.org<\/span>/);
  assert.doesNotMatch(
    pages.entryPage(plain, plain.entries[0]),
    /class="thumb"/,
  );
});

test("the board is one list: the pinned entry first, then newest first, with the counters", () => {
  const html = pages.indexPage(
    boardOf({
      entries: [
        { slug: "an-entry", ...entry({ pinned: true }) },
        {
          slug: "another",
          ...entry({
            url: "https://example.org/b",
            category: "reading",
            added: "2026-12-31",
          }),
        },
      ],
    }),
    "https://github.com/irvan-putra/semat/new/main?filename=x",
  );
  assert.match(html, /class="pin"/);
  assert.match(html, /href="category\/reading\/">Reading<\/a>/);
  assert.match(html, /Feedback/);
  assert.doesNotMatch(html, /<h2[^>]*>Pinned/);
  assert.doesNotMatch(html, /<h2 id="c-/);
  assert.equal((html.match(/<li class="entry">/g) || []).length, 2);
  assert.ok(
    html.indexOf('href="https://example.org/a"') <
      html.indexOf('href="https://example.org/b"'),
    "the pinned entry comes first even though the other one is newer",
  );
});

test("an empty board says so once, and a board with entries has no pinned heading", () => {
  const empty = pages.indexPage(
    boardOf({ entries: [] }),
    "https://example.org/new",
  );
  assert.match(empty, /Nothing here yet\./);
  assert.doesNotMatch(empty, /Pinned/);
  const one = pages.indexPage(boardOf(), "https://example.org/new");
  assert.doesNotMatch(one, /Pinned/);
  assert.doesNotMatch(one, /Nothing here yet\./);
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

test("a person file's github field has to look like a GitHub handle", () => {
  // The field is a handle, not an address: the link is built from it, so a value that is not a
  // handle is a problem to fix in the file rather than a link to draw.
  const problems = board.validate(
    boardOf({
      people: [
        { handle: "eka", name: "Eka", github: "https://github.com/eka" },
      ],
    }),
  );
  assert.ok(
    problems.some((problem) => /github handle/.test(problem)),
    problems.join("; "),
  );
});

test("a person file may carry a name alone, and the page then has no GitHub link", () => {
  // A person whose GitHub account is not known: the file is their page, it carries the name they
  // are known by, and with no handle there is no link to build (Irvan, 1 January 2027).
  const data = boardOf({
    people: [{ handle: "andi-christian", name: "Andi Christian" }],
    entries: [{ slug: "an-entry", ...entry({ uploader: "andi-christian" }) }],
  });
  const html = pages.personPage(data, board.personFor(data, "andi-christian"));
  assert.match(html, /<h1>Andi Christian<\/h1>/);
  // The feedback box names GitHub for its sign-in, so what is asked is that the page has no link
  // list at all: with no handle there is nothing to link to.
  assert.doesNotMatch(html, /<p class="elsewhere">/);
  assert.doesNotMatch(html, /<\/h1>\s*<p class="note">/);
});

test("a person file that names a handle links to it, and keeps the page it already had", () => {
  // The handle arriving later is one field in the file: the page address is the file's own name, so
  // it does not move when the handle turns up.
  const data = boardOf({
    people: [
      {
        handle: "andi-christian",
        name: "Andi Christian",
        github: "andichristian",
      },
    ],
    entries: [{ slug: "an-entry", ...entry({ uploader: "andi-christian" }) }],
  });
  const person = board.personFor(data, "andi-christian");
  const html = pages.personPage(data, person);
  assert.strictEqual(
    person.handle,
    "andi-christian",
    "the page keeps its address",
  );
  assert.match(html, /href="https:\/\/github.com\/andichristian"/);
});

test("an entry that names the handle lands on the same page as one that names the file", () => {
  // Two entries, one written through the form with the GitHub handle and one naming the person's
  // file, are one person and one page rather than two.
  const data = boardOf({
    people: [
      {
        handle: "andi-christian",
        name: "Andi Christian",
        github: "andichristian",
      },
    ],
    entries: [
      { slug: "one", ...entry({ uploader: "andi-christian" }) },
      { slug: "two", ...entry({ uploader: "andichristian" }) },
    ],
  });
  const people = board.peopleOf(data);
  assert.strictEqual(people.length, 1, "one person, not two");
  assert.strictEqual(
    board.personFor(data, "andichristian").handle,
    "andi-christian",
  );
  const html = pages.personPage(data, people[0]);
  assert.match(html, /2 links posted/);
});

test("a person with no file at all still gets the GitHub link, and no invented bio", () => {
  // The handle is a GitHub handle, so the link is the page's own: a profile file adds a bio and any
  // other link, and its absence is not a page missing something obvious (Irvan, 1 January 2027).
  const data = boardOf({
    people: [],
    entries: [{ slug: "an-entry", ...entry() }],
  });
  const html = pages.personPage(data, board.peopleOf(data)[0]);
  assert.match(html, /class="elsewhere"/);
  assert.match(
    html,
    /<a href="https:\/\/github.com\/eka" rel="noopener noreferrer">GitHub<\/a>/,
  );
  // The feedback box carries a note of its own, so what is asked is that nothing sits between the
  // heading and the link list: no bio was invented for a handle nobody wrote a file for.
  assert.doesNotMatch(html, /<\/h1>\s*<p class="note">/);
});

test("a person with no links of their own and none posted says so, and a handle links", () => {
  const withHandle = boardOf({
    people: [{ handle: "eka", name: "Eka", github: "eka" }],
    entries: [],
  });
  const html = pages.personPage(withHandle, withHandle.people[0]);
  assert.match(html, /href="https:\/\/github.com\/eka"/);
  assert.match(html, /0 links posted/);
  assert.match(html, /Nothing here yet\./);
});

test("an entry page carries the link, the counter line and the comment box", () => {
  const data = boardOf();
  const html = pages.entryPage(data, data.entries[0]);
  assert.match(html, /Open the link/);
  assert.match(html, /data-count-key="entry\/an-entry" hidden/);
  assert.match(html, /data-count="clicks"/);
  assert.doesNotMatch(html, /four hours/);
  assert.match(html, /data-goatcounter-click="\/entry\/an-entry\/click"/);
  assert.match(html, /data-feedback/);
});

function merged(overrides) {
  return {
    categories: [
      { slug: "tools", name: "Tools", description: "Things to try." },
      { slug: "reading", name: "Reading", description: "Long reads." },
    ],
    people: [{ handle: "eka", ...person() }],
    entries: [
      { slug: "first", ...entry({ title: "First", added: "2026-12-30" }) },
      {
        slug: "second",
        ...entry({
          title: "Second",
          url: "https://example.org/b",
          added: "2026-12-29",
        }),
      },
    ],
    merges: [
      { id: "m-one", a: "first", b: "second", by: "eka", date: "2026-12-31" },
    ],
    ...overrides,
  };
}

test("loadBoard reads the merges file, and a board without one has none", () => {
  const root = boardDir({
    merges: [
      { id: "m-one", a: "first", b: "second", by: "eka", date: "2026-12-31" },
    ],
    entries: [
      { slug: "first", ...entry() },
      { slug: "second", ...entry({ url: "https://example.org/b" }) },
    ],
  });
  assert.deepEqual(
    board.loadBoard(root).merges.map((merge) => merge.id),
    ["m-one"],
  );
  assert.deepEqual(board.loadBoard(boardDir()).merges, []);
});

test("a merge names two entries that exist, once, and says who and when", () => {
  const problems = board.validate(
    boardOf({
      entries: [
        { slug: "first", ...entry() },
        { slug: "second", ...entry({ url: "https://example.org/b" }) },
      ],
      merges: [
        {
          id: "Not A Slug",
          a: "first",
          b: "nope",
          by: "eka",
          date: "yesterday",
          status: "gone",
          colour: "red",
        },
        { id: "m-two", a: "first", b: "first", by: "eka", date: "2026-12-31" },
        { id: "m-two", a: "first", b: "second", by: "eka", date: "2026-12-31" },
        {
          id: "m-four",
          a: "second",
          b: "first",
          by: "eka",
          date: "2026-12-31",
        },
        {},
      ],
    }),
  );
  for (const expected of [
    'data/merges.json: Not A Slug: "colour" is not a field here',
    "data/merges.json: Not A Slug: the id is lowercase letters, digits and dashes",
    'data/merges.json: Not A Slug: "b" is not a file in data/entries/, so there is nothing to merge',
    'data/merges.json: Not A Slug: "date" is a date, as 2026-12-30',
    'data/merges.json: Not A Slug: "status" is active or archived',
    "data/merges.json: m-two: a merge names two different entries",
    "data/merges.json: m-two: this id is used twice",
    "data/merges.json: m-four: this pair is named twice",
    'data/merges.json: undefined: "a" is required',
    'data/merges.json: undefined: "id" is required',
  ]) {
    assert.ok(problems.includes(expected), `expected: ${expected}`);
  }
  assert.equal(problems.length, 17);
});

test("a merges file that is not a list is named as such", () => {
  assert.deepEqual(board.validate(boardOf({ merges: {} })), [
    "data/merges.json: the whole file is one list, as []",
  ]);
});

test("a merge joins two entries, a second merge joins the third, and a lone entry stays alone", () => {
  const groups = board.mergeGroups(
    [
      { a: "one", b: "two" },
      { a: "two", b: "three" },
      { a: "one", b: "two" },
    ],
    ["one", "two", "three", "four"],
  );
  assert.deepEqual(groups.get("one"), ["one", "two", "three"]);
  assert.deepEqual(groups.get("three"), ["one", "two", "three"]);
  assert.equal(groups.get("four"), undefined);
});

test("an archived merge groups nothing, and a merge naming an entry that is not there is ignored", () => {
  const groups = board.mergeGroups(
    [
      { a: "one", b: "two", status: "archived" },
      { a: "one", b: "gone" },
    ],
    ["one", "two"],
  );
  assert.equal(groups.size, 0);
});

test("two merged entries are one row that counts the other and points at the page that lists it", () => {
  const data = merged();
  assert.deepEqual(board.validate(data), []);
  const html = pages.indexPage(data, "https://example.org/new");
  assert.equal((html.match(/<li class="entry">/g) || []).length, 1);
  assert.match(html, /href="entry\/first\/">\+1 more/);
  assert.equal((html.match(/\+1 more/g) || []).length, 1);
});

test("a merge never takes an entry's own page away, and each page names the other", () => {
  const data = merged();
  const files = site
    .pageFiles(data, "https://example.org/new")
    .map((page) => page.file);
  assert.ok(files.includes("entry/first/index.html"));
  assert.ok(files.includes("entry/second/index.html"));
  assert.match(
    pages.entryPage(data, data.entries[0]),
    /Merged with <a href="..\/..\/entry\/second\/">Second<\/a>\. Each keeps its own page\./,
  );
  assert.match(
    pages.entryPage(data, data.entries[1]),
    /Merged with <a href="..\/..\/entry\/first\/">First<\/a>\./,
  );
});

test("a merged entry carries the way out: the file without its record, ready to paste", () => {
  const data = merged();
  const html = pages.entryPage(data, data.entries[0]);
  assert.match(html, /Undo this merge/);
  assert.match(
    html,
    /The merge is one record in <code>data\/merges\.json<\/code>\. Take it out and the two rows come back; neither entry file changes\./,
  );
  // The block is the merge file with this record gone, and it is what the copy button copies.
  assert.match(html, /<pre id="unmerge-block" tabindex="0">\[\s*\]\s*<\/pre>/);
  assert.match(
    html,
    /data-copy="unmerge-block">Copy the file without this record/,
  );
  // GitHub's pre-filled new-file page only works for a file that does not exist, so the second
  // step is the edit page of the file that does.
  assert.match(
    html,
    /href="https:\/\/github\.com\/irvan-putra\/semat\/edit\/main\/data\/merges\.json"/,
  );
  // A board with two merges keeps the other one, and leaves out only this entry's.
  const two = merged({
    merges: [
      ...merged().merges,
      { id: "m-two", a: "third", b: "fourth", by: "eka", date: "2026-12-30" },
    ],
    entries: [
      ...merged().entries,
      { slug: "third", ...entry({ title: "Third" }) },
      {
        slug: "fourth",
        ...entry({ title: "Fourth", url: "https://example.org/fourth" }),
      },
    ],
  });
  const kept = pages.entryPage(two, two.entries[0]);
  assert.match(kept, /&quot;id&quot;: &quot;m-two&quot;/);
  assert.doesNotMatch(kept, /&quot;id&quot;: &quot;m-one&quot;/);
  // An entry that is not merged has no box at all, and an archived merge is not a merge to undo.
  assert.doesNotMatch(
    pages.entryPage(boardOf(), boardOf().entries[0]),
    /Undo this merge/,
  );
  const archived = merged({
    merges: [
      {
        id: "m-one",
        a: "first",
        b: "second",
        by: "eka",
        date: "2026-12-31",
        status: "archived",
      },
    ],
  });
  assert.doesNotMatch(
    pages.entryPage(archived, archived.entries[0]),
    /Undo this merge/,
  );
});

test("archiving the merge puts both rows back and leaves nothing else changed", () => {
  const data = merged({
    merges: [
      {
        id: "m-one",
        a: "first",
        b: "second",
        by: "eka",
        date: "2026-12-31",
        status: "archived",
      },
    ],
  });
  assert.deepEqual(board.validate(data), []);
  const html = pages.indexPage(data, "https://example.org/new");
  assert.equal((html.match(/<li class="entry">/g) || []).length, 2);
  assert.doesNotMatch(html, /more/);
  assert.doesNotMatch(pages.entryPage(data, data.entries[0]), /Merged with/);
});

test("a merge across two categories is one row on the board, and a row on each category page", () => {
  const data = merged({
    entries: [
      { slug: "first", ...entry({ title: "First", added: "2026-12-30" }) },
      {
        slug: "second",
        ...entry({
          title: "Second",
          url: "https://example.org/b",
          added: "2026-12-29",
          category: "reading",
        }),
      },
    ],
  });
  const boardHtml = pages.indexPage(data, "https://example.org/new");
  assert.equal((boardHtml.match(/<li class="entry">/g) || []).length, 1);
  assert.equal((boardHtml.match(/\+1 more/g) || []).length, 1);
  const tools = pages.categoryPage(data, data.categories[0]);
  const reading = pages.categoryPage(data, data.categories[1]);
  assert.equal((tools.match(/<li class="entry">/g) || []).length, 1);
  assert.equal((reading.match(/<li class="entry">/g) || []).length, 1);
  assert.match(reading, /\+1 more/);
});

test("every page carries the feedback box, with a subject that names the page", () => {
  const data = boardOf();
  const pagesWithSubjects = [
    [
      pages.indexPage(data, "https://example.org/new"),
      "Comments on the board open",
    ],
    [pages.categoriesPage(data), "Comments on the categories list open"],
    [pages.peoplePage(data), "Comments on the people list open"],
    [
      pages.categoryPage(data, data.categories[0]),
      "Comments on the Tools list open",
    ],
    [
      pages.personPage(data, data.people[0]),
      "Comments on Eka&#39;s links open",
    ],
    [pages.entryPage(data, data.entries[0]), "Comments on An entry open"],
  ];
  for (const [html, subject] of pagesWithSubjects) {
    assert.match(html, /data-feedback/);
    assert.ok(html.includes(subject), `expected: ${subject}`);
  }
});

test("the thread a comment opens is keyed by the page's own address, so two pages never share one", () => {
  loadInBrowser(path.join(ROOT, "site", "assets", "feedback.js"), null);
  assert.equal(global.sematFeedback.config.issueTerm, "pathname");
});

test("every page the board has is in the list", () => {
  const files = site.pageFiles(boardOf()).map((page) => page.file);
  assert.deepEqual(files, [
    "index.html",
    "category/index.html",
    "person/index.html",
    "guide/index.html",
    "add/index.html",
    "category/tools/index.html",
    "category/reading/index.html",
    "person/eka/index.html",
    "entry/an-entry/index.html",
  ]);
});

test("the build writes every page and copies the assets", () => {
  const root = boardDir();
  const outDir = path.join(root, "_site");
  const result = site.buildSite({ root, outDir });
  assert.deepEqual(result, { assets: 9, pages: 9 });
  assert.ok(
    fs.existsSync(path.join(outDir, "entry", "an-entry", "index.html")),
  );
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
    duplicates: [],
  });
});

test("only another host or a mail address is external", () => {
  assert.equal(checks.isExternal("https://example.org"), true);
  assert.equal(checks.isExternal("http://example.org"), true);
  assert.equal(checks.isExternal("mailto:eka@example.org"), true);
  assert.equal(checks.isExternal("//example.org"), true);
  assert.equal(checks.isExternal("category/tools/"), false);
});

test("localLinks keeps the local ones and drops the rest", () => {
  const html =
    '<a href="category/tools/">x</a><a href="https://example.org">y</a><img src="assets/a.png">';
  assert.deepEqual(checks.localLinks(html), [
    "category/tools/",
    "assets/a.png",
  ]);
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
  assert.doesNotMatch(html, /<p class="note"><\/p>/);
});

test("the button in the header opens the form, and the guide's adding section is one line behind it", () => {
  const html = pages.indexPage(boardOf(), "https://example.org/new?x=1");
  assert.match(html, /aria-label="Add a link">\+<\/a>/);
  assert.match(html, /href="add\/"/);
  // The editor is on the guide, not in the header: the form is the way in, and the file is the
  // short alternative for anything the form cannot say.
  assert.doesNotMatch(html, /example\.org\/new/);
  const guide = pages.guidePage(boardOf(), "https://example.org/new?x=1");
  assert.match(guide, /<h2 id="adding">Adding one<\/h2>/);
  assert.match(guide, /<a class="button" href="\.\.\/add\/">Add a link<\/a>/);
  assert.match(guide, /Rather write the file by hand\?/);
  assert.match(
    guide,
    /href="https:\/\/example.org\/new\?x=1"[^>]*data-add-entry/,
  );
  assert.match(guide, /blob\/main\/CONTRIBUTING\.md/);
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
  const skeleton = JSON.parse(board.withoutNotes(addEntry.templateFor(ROOT)));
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
  const text = addEntry.templateFor(ROOT);
  const skeleton = JSON.parse(board.withoutNotes(text));
  assert.match(skeleton.url, /PASTE-THE-LINK-HERE/);
  assert.match(skeleton.uploader, /your-github-handle/);
  assert.equal(
    skeleton.added,
    undefined,
    "the submitter is not asked for a date",
  );
  assert.match(
    text,
    /"category": "tools",\s*\/\/ one of the slugs in data\/categories\.json/,
  );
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
    getAttribute: () => "entry/an-entry",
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

test("the guide page states the fields, the categories and a prompt to copy", () => {
  const board = boardOf({
    categories: [
      {
        slug: "tools",
        name: "Tools",
        description: "apps, libraries, services",
      },
      {
        slug: "reading",
        name: "Reading",
        description: "articles, papers, write-ups",
      },
      {
        slug: "events",
        name: "Events",
        description: "meetups, talks, showcases",
      },
      {
        slug: "community",
        name: "Community",
        description: "groups, fellows, strangers",
      },
    ],
  });
  const html = pages.guidePage(board, "https://example.org/new");
  for (const slug of ["tools", "reading", "events", "community"]) {
    assert.match(html, new RegExp(`<code>${slug}</code>`));
  }
  assert.match(html, /data-copy="prompt-block"/);
  assert.match(html, /<pre id="prompt-block" tabindex="0">/);
  assert.match(html, /One link is one file/);
  assert.match(html, /There is no date field/);
  assert.match(html, /data-add-entry/);
});

test("the copy button puts the prompt on the clipboard, and selects it when it cannot", async () => {
  loadInBrowser(path.join(ROOT, "site", "assets", "copy.js"), null);
  const written = [];
  const clicks = [];
  const button = {
    textContent: "Copy",
    getAttribute: () => "prompt-block",
    addEventListener: (event, handler) => clicks.push({ event, handler }),
  };
  const block = { textContent: "the prompt" };
  const doc = {
    querySelectorAll: () => [button],
    getElementById: (id) => (id === "prompt-block" ? block : null),
  };

  global.sematCopy.wire(doc, {
    writeText: (text) => {
      written.push(text);
      return Promise.resolve();
    },
  });
  clicks[0].handler();
  await Promise.resolve();
  assert.deepEqual(written, ["the prompt"]);
  assert.equal(button.textContent, "Copied");

  // A browser that refuses the clipboard, or has none, gets the text selected instead.
  const selected = [];
  const range = { selectNodeContents: (node) => selected.push(node) };
  doc.createRange = () => range;
  const before = global.getSelection;
  global.getSelection = () => ({
    removeAllRanges: () => selected.push("cleared"),
    addRange: (added) => selected.push(added),
  });
  try {
    global.sematCopy.wire(doc, {
      writeText: () => Promise.reject(new Error("no")),
    });
    clicks[1].handler();
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(button.textContent, "Select the text above");
    assert.equal(selected[2], range);

    global.sematCopy.wire(doc, null);
    clicks[2].handler();
    assert.equal(selected.length, 6);

    global.getSelection = () => null;
    global.sematCopy.wire(doc, undefined);
    clicks[3].handler();

    global.getSelection = undefined;
    global.sematCopy.wire(doc, undefined);
    clicks[3].handler();

    delete doc.createRange;
    global.sematCopy.wire(doc, undefined);
    clicks[4].handler();

    // A button whose block is not on the page does nothing at all.
    doc.getElementById = () => null;
    global.sematCopy.wire(doc, { writeText: () => Promise.resolve() });
    clicks[5].handler();
    assert.equal(button.textContent, "Select the text above");
  } finally {
    global.getSelection = before;
    delete global.getSelection;
  }
});

test("the copy script does nothing on a page with no document", () => {
  loadInBrowser(path.join(ROOT, "site", "assets", "copy.js"), null);
  global.sematCopy.wire(null, undefined);
  // A page with no such button is wired to nothing, and that is not an error.
  global.sematCopy.wire({ querySelectorAll: () => [] }, undefined);
  // In a browser the script finds the document on `window`, so that path is loaded once too.
  global.window = globalThis;
  try {
    loadInBrowser(path.join(ROOT, "site", "assets", "copy.js"), null);
  } finally {
    delete global.window;
  }
});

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
  assert.equal(global.goatcounter.path, "/entry/an-entry/");
  await new Promise((ready) => setImmediate(ready));
  assert.deepEqual(asked, [
    "https://vanipy.goatcounter.com/counter/entry/an-entry.json",
    "https://vanipy.goatcounter.com/counter/entry/an-entry/click.json",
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
  assert.equal(global.goatcounter.path, "/entry/an-entry/");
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
    "https://irvan.goatcounter.com/counter/entry/an-entry.json",
    "https://irvan.goatcounter.com/counter/entry/an-entry/click.json",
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
    "build: 9 pages and 9 assets in _site/",
    "links: 128 local links in 9 pages, 0 problem(s)",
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

test("the repair command names what it put back and which link is duplicated", async () => {
  const root = boardDir({ entries: [{ slug: "kept", ...entry() }] });
  const previous = JSON.stringify(
    entry({ title: "The one that was there", url: "https://example.org/old" }),
  );
  const said = [];
  const git = (args) =>
    args[0] === "diff" ? "M\tdata/entries/kept.json\n" : previous;
  assert.equal(
    await repairCli.main({
      argv: ["--before", "abc123"],
      root,
      out: { log: (line) => said.push(line) },
      git,
      fetchPage: async () => null,
    }),
    1,
  );
  assert.ok(
    said.some((line) =>
      line.startsWith(
        `data/entries/kept.json -> data/entries${path.sep}the-one-that-was-there.json: was overwritten`,
      ),
    ),
    said.join("\n"),
  );

  const twice = boardDir({
    entries: [
      { slug: "first", ...entry() },
      { slug: "second", ...entry({ added: "2026-12-31" }) },
    ],
  });
  const noted = [];
  await repairCli.main({
    argv: [],
    root: twice,
    out: { log: (line) => noted.push(line) },
    git: () => "",
    fetchPage: async () => null,
  });
  assert.ok(
    noted.includes(
      "data/entries/second.json: names the same link as data/entries/first.json, and the board will not build until one of them goes",
    ),
    noted.join("\n"),
  );
  assert.ok(
    noted.includes(
      "0 change(s) (nothing written: pass --write), 1 duplicate link(s)",
    ),
  );
});

test("the entry check fails a duplicate pair, and a build of it refuses", () => {
  const root = boardDir({
    entries: [
      { slug: "first", ...entry() },
      { slug: "second", ...entry({ added: "2026-12-31" }) },
    ],
  });
  const said = [];
  const code = cli.runEntries(
    { root, outDir: path.join(root, "_site") },
    {
      log: (line) => said.push(line),
      error: (line) => said.push(`ERROR ${line}`),
    },
  );
  assert.equal(code, 1);
  assert.ok(
    said.includes(
      "ERROR data/entries/second.json: names the same link as data/entries/first.json; one link is one entry",
    ),
    said.join("\n"),
  );
  assert.ok(said.includes("entries: 2 files, 1 problem(s)"));
  assert.throws(
    () => site.buildSite({ root, outDir: path.join(root, "_site") }),
    /one link is one entry/,
  );
});

test("an image that fails is dropped from the card, and one that loads is kept", () => {
  const dropped = [];
  const listening = [];
  const broken = {
    complete: true,
    naturalWidth: 0,
    remove: () => dropped.push("broken"),
  };
  const late = {
    complete: false,
    naturalWidth: 0,
    remove: () => dropped.push("late"),
    addEventListener: (event, handler) => listening.push({ event, handler }),
  };
  const fine = {
    complete: true,
    naturalWidth: 40,
    remove: () => dropped.push("fine"),
    addEventListener: (event, handler) => listening.push({ event, handler }),
  };
  const doc = { querySelectorAll: () => [broken, late, fine] };
  loadInBrowser(path.join(ROOT, "site", "assets", "images.js"), doc);
  assert.deepEqual(dropped, ["broken"]);
  assert.equal(listening.length, 2);
  listening[0].handler();
  assert.deepEqual(dropped, ["broken", "late"]);
});

test("the image script does nothing on a page with no document", () => {
  loadInBrowser(path.join(ROOT, "site", "assets", "images.js"), null);
});

test("the five command files run a process of their own", () => {
  for (const name of [
    "build_site.js",
    "check_entries.js",
    "check_links.js",
    "repair_entries.js",
  ]) {
    const run = spawnSync(process.execPath, [path.join(ROOT, "tools", name)], {
      env: process.env,
    });
    assert.equal(run.status, 0, `${name} exited ${run.status}`);
  }
  // The submission command needs an issue to read. An issue that names no link is an answer and
  // not a write, which is what keeps this test off the repository's own data.
  const body = path.join(tempDir(), "issue.md");
  fs.writeFileSync(body, "### Something else\n\nNot a submission.\n");
  const run = spawnSync(
    process.execPath,
    [
      path.join(ROOT, "tools", "submit_issue.js"),
      "--body-file",
      body,
      "--author",
      "eka",
      "--number",
      "19",
    ],
    { env: process.env, encoding: "utf8" },
  );
  assert.equal(run.status, 0, `submit_issue.js exited ${run.status}`);
  assert.match(run.stdout, /ignored: nothing written/);
});

// A submitted issue, in the shape GitHub writes one: each field's label as a heading, the answer
// under it.
function issueBody(url, category) {
  return `### Link\n\n${url}\n\n### Category\n\n${category}\n`;
}

test("an issue form's headings are read into their answers, by label or by id", () => {
  const found = submit.sections(issueBody("https://example.org/a", "tools"));
  assert.equal(found.get("link"), "https://example.org/a");
  assert.equal(found.get("category"), "tools");
  const byId = submit.sections(
    "### Url\n\nhttps://example.org/b\n### Category\n\nreading",
  );
  assert.equal(byId.get("url"), "https://example.org/b");
  assert.equal(submit.sections("just a sentence").size, 0);
});

test("a submission names its link and category, and says what is wrong with them", () => {
  assert.deepEqual(
    submit.submission(issueBody("https://example.org/a", "tools"), [
      "tools",
      "reading",
    ]),
    {
      asked: true,
      url: "https://example.org/a",
      category: "tools",
      problems: [],
    },
  );
  assert.deepEqual(
    submit.submission(issueBody("", "nope"), ["tools", "reading"]).problems,
    ["the link is empty", '"nope" is not one of tools, reading'],
  );
  assert.deepEqual(
    submit.submission(issueBody("http://example.org/a", "tools"), ["tools"])
      .problems,
    ['"http://example.org/a" is not an https address'],
  );
  assert.equal(
    submit.submission("### Something else\n\nhello", ["tools"]).asked,
    false,
  );
});

test("the entry takes the page's own words, and the link's when the page could not be read", () => {
  const read = submit.draftFor({
    url: "https://example.org/a",
    category: "tools",
    author: "eka",
    page: {
      title: "A page",
      description: "What it is.",
      image: "https://example.org/i.png",
      favicon: "https://example.org/f.ico",
    },
    today: "2026-12-31",
  });
  assert.deepEqual(read.entry, {
    url: "https://example.org/a",
    title: "A page",
    description: "What it is.",
    category: "tools",
    uploader: "eka",
    image: "https://example.org/i.png",
    favicon: "https://example.org/f.ico",
    fetched: "2026-12-31",
  });
  assert.equal(read.titleFrom, "page");
  const unread = submit.draftFor({
    url: "https://example.org/a",
    category: "tools",
    author: "eka",
    page: null,
    today: "2026-12-31",
  });
  assert.deepEqual(unread.entry, {
    url: "https://example.org/a",
    title: "https://example.org/a",
    category: "tools",
    uploader: "eka",
  });
  assert.equal(unread.titleFrom, "link");
});

test("a page with no description and no picture leaves both out, and one that is too long is cut", () => {
  const plain = submit.draftFor({
    url: "https://example.org/a",
    category: "tools",
    author: "eka",
    page: { title: "A page", description: "", image: "", favicon: "" },
    today: "2026-12-31",
  });
  assert.equal(plain.entry.description, undefined);
  assert.equal(plain.entry.image, undefined);
  assert.equal(plain.entry.favicon, undefined);
  assert.equal(plain.entry.fetched, "2026-12-31");
  const long = submit.draftFor({
    url: "https://example.org/a",
    category: "tools",
    author: "eka",
    page: {
      title: "t".repeat(120),
      description: "d".repeat(500),
      image: "",
      favicon: "",
    },
    today: "2026-12-31",
  });
  assert.equal(long.entry.title.length, 80);
  assert.equal(long.entry.description.length, 400);
});

test("a description cut mid-word stops at the whole word and says it was cut", () => {
  // 90 words of five characters: the 400th character lands inside a word, which is how the CORS
  // entry came to end "the server will permit the actual re".
  const words = `${"alpha ".repeat(89)}lastword`;
  const read = submit.draftFor({
    url: "https://example.org/a",
    category: "reading",
    author: "eka",
    page: { title: "A page", description: words, image: "", favicon: "" },
    today: "2026-12-31",
  });
  const cut = read.entry.description;
  assert.ok(
    cut.length <= 400,
    "the cut stays inside the limit the entry rules allow",
  );
  assert.ok(cut.endsWith("\u2026"), "a cut description says it was cut");
  assert.ok(
    /alpha\u2026$/.test(cut),
    "the cut lands after a whole word rather than inside one: " +
      cut.slice(-20),
  );
});

test("a description with a sentence ending just inside the limit is cut at that sentence", () => {
  const sentence = `${"a".repeat(380)}.`;
  const read = submit.draftFor({
    url: "https://example.org/a",
    category: "reading",
    author: "eka",
    page: {
      title: "A page",
      description: `${sentence} And this second sentence is the part that does not fit.`,
      image: "",
      favicon: "",
    },
    today: "2026-12-31",
  });
  assert.equal(read.entry.description, `${sentence}\u2026`);
});

test("the file name is the title as a slug, or the host and path when the title is the link", () => {
  assert.equal(
    submit.nameFor(
      { url: "https://www.example.org/a/b", title: "A Page, Really!" },
      "page",
      new Set(),
    ),
    "a-page-really",
  );
  assert.equal(
    submit.nameFor(
      {
        url: "https://www.example.org/a/b",
        title: "https://www.example.org/a/b",
      },
      "link",
      new Set(),
    ),
    "example-org-a-b",
  );
  assert.equal(
    submit.nameFor(
      { url: "https://example.org/", title: "Taken" },
      "page",
      new Set(["taken"]),
    ),
    "taken-2",
  );
});

test("an issue that is not a submission is left alone", async () => {
  const root = boardDir();
  const result = await submit.run({
    root,
    body: "### Something else\n\nhello\n",
    author: "eka",
    number: "19",
    today: "2026-12-31",
    fetchPage: async () => null,
  });
  assert.deepEqual(result, { status: "ignored" });
});

test("a submission with a bad link, category or handle is said back, and nothing is written", async () => {
  const root = boardDir();
  const result = await submit.run({
    root,
    body: issueBody("http://example.org/a", "nope"),
    author: "eka",
    number: "19",
    today: "2026-12-31",
    fetchPage: async () => null,
  });
  assert.equal(result.status, "invalid");
  assert.deepEqual(result.problems, [
    '"http://example.org/a" is not an https address',
    '"nope" is not one of tools, reading',
  ]);
  assert.match(result.comment, /Nothing was opened for this issue/);
  assert.match(result.comment, /- "nope" is not one of tools, reading/);
  const handle = await submit.run({
    root,
    body: issueBody("https://example.org/a", "tools"),
    author: "not a handle",
    number: "19",
    today: "2026-12-31",
    fetchPage: async () => null,
  });
  assert.deepEqual(handle.problems, ['"not a handle" is not a GitHub handle']);
  assert.deepEqual(fs.readdirSync(path.join(root, "data", "entries")), [
    "an-entry.json",
  ]);
});

test("a link the board already carries opens nothing, and says which entry has it", async () => {
  const root = boardDir();
  const result = await submit.run({
    root,
    body: issueBody("https://example.org/a", "tools"),
    author: "eka",
    number: "19",
    today: "2026-12-31",
    fetchPage: async () => null,
  });
  assert.equal(result.status, "duplicate");
  assert.deepEqual(result.existing, { slug: "an-entry", uploader: "eka" });
  assert.match(
    result.comment,
    /Already on the board: <https:\/\/vanipy.com\/semat\/entry\/an-entry\/>/,
  );
  assert.deepEqual(fs.readdirSync(path.join(root, "data", "entries")), [
    "an-entry.json",
  ]);
});

test("a submission writes the entry complete, from one read of the page", async () => {
  const root = boardDir();
  const result = await submit.run({
    root,
    body: issueBody("https://example.org/a-page", "reading"),
    author: "eka",
    number: "19",
    today: "2026-12-31",
    fetchPage: async () =>
      '<title>A page</title><meta name="description" content="What it is."><meta property="og:image" content="/i.png"><link rel="icon" href="/f.ico">',
  });
  assert.equal(result.status, "entry");
  assert.equal(result.slug, "a-page");
  assert.equal(result.file, "data/entries/a-page.json");
  assert.equal(result.titleFrom, "page");
  assert.equal(result.read, true);
  const written = JSON.parse(
    fs.readFileSync(path.join(root, "data", "entries", "a-page.json"), "utf8"),
  );
  assert.deepEqual(written, {
    url: "https://example.org/a-page",
    title: "A page",
    description: "What it is.",
    category: "reading",
    uploader: "eka",
    image: "https://example.org/i.png",
    favicon: "https://example.org/f.ico",
    fetched: "2026-12-31",
  });
  assert.deepEqual(
    board.validate(
      boardOf({
        entries: [{ slug: "a-page", ...written, added: "2026-12-31" }],
        people: [],
      }),
    ),
    [],
  );
  assert.equal(result.prTitle, "feature: A page (#19)");
  assert.match(result.prBody, /Closes #19\./);
  assert.match(result.prBody, /picture: the page's own image and icon/);
  assert.match(result.prBody, /description: from the page/);
  assert.match(
    result.comment,
    /`data\/entries\/a-page\.json`, titled "A page"/,
  );
});

test("a page that cannot be read leaves the link as the title, and the pull request says so", async () => {
  const root = boardDir();
  const result = await submit.run({
    root,
    body: issueBody("https://example.org/a-page", "tools"),
    author: "eka",
    number: "19",
    today: "2026-12-31",
    fetchPage: async () => null,
  });
  assert.equal(result.titleFrom, "link");
  assert.equal(result.read, false);
  // A title that is the link has no words to make a name from, so the name is the host and path.
  assert.equal(result.slug, "example-org-a-page");
  const written = JSON.parse(
    fs.readFileSync(
      path.join(root, "data", "entries", "example-org-a-page.json"),
      "utf8",
    ),
  );
  assert.deepEqual(written, {
    url: "https://example.org/a-page",
    title: "https://example.org/a-page",
    category: "tools",
    uploader: "eka",
  });
  assert.deepEqual(
    board.validate(
      boardOf({
        entries: [
          { slug: "example-org-a-page", ...written, added: "2026-12-31" },
        ],
        people: [],
      }),
    ),
    [],
  );
  assert.match(
    result.prBody,
    /the link itself, because the page could not be read/,
  );
  assert.match(result.prBody, /not read: the page could not be read/);
  assert.match(result.comment, /could not be read/);
});

test("a submission can be read without writing the file", async () => {
  const root = boardDir();
  const result = await submit.run({
    root,
    body: issueBody("https://example.org/a-page", "tools"),
    author: "eka",
    number: "19",
    today: "2026-12-31",
    fetchPage: async () => "<title>From the page</title>",
    write: false,
  });
  assert.equal(result.status, "entry");
  assert.deepEqual(fs.readdirSync(path.join(root, "data", "entries")), [
    "an-entry.json",
  ]);
});

test("the command writes the entry and the four things the workflow says next", async () => {
  const root = boardDir();
  const dir = tempDir();
  const body = path.join(tempDir(), "issue.md");
  fs.writeFileSync(body, issueBody("https://example.org/a-page", "tools"));
  const said = [];
  const code = await submit.main({
    argv: [
      "--body-file",
      body,
      "--author",
      "eka",
      "--number",
      "19",
      "--out",
      dir,
    ],
    root,
    out: { log: (line) => said.push(line) },
    fetchPage: async () => "<title>From the page</title>",
    today: "2026-12-31",
  });
  assert.equal(code, 0);
  assert.deepEqual(said, ["entry: data/entries/from-the-page.json"]);
  assert.deepEqual(
    JSON.parse(fs.readFileSync(path.join(dir, "result.json"), "utf8")),
    {
      status: "entry",
      slug: "from-the-page",
      file: "data/entries/from-the-page.json",
      title: "From the page",
      titleFrom: "page",
      read: true,
    },
  );
  assert.match(
    fs.readFileSync(path.join(dir, "pr-title.txt"), "utf8"),
    /\(#19\)$/,
  );
  assert.match(
    fs.readFileSync(path.join(dir, "pr-body.md"), "utf8"),
    /Closes #19\./,
  );
  assert.match(
    fs.readFileSync(path.join(dir, "comment.md"), "utf8"),
    /from-the-page/,
  );
  assert.ok(
    fs.existsSync(path.join(root, "data", "entries", "from-the-page.json")),
  );
});

test("the command without an out directory says its answer and writes nothing else", async () => {
  const root = boardDir();
  const body = path.join(tempDir(), "issue.md");
  fs.writeFileSync(body, issueBody("http://example.org/a", "tools"));
  const said = [];
  const code = await submit.main({
    argv: ["--body-file", body, "--author", "eka", "--number", "19"],
    root,
    out: { log: (line) => said.push(line) },
    fetchPage: async () => null,
    today: "2026-12-31",
  });
  assert.equal(code, 0);
  assert.deepEqual(said, ["invalid: nothing written"]);
});

test("the command refuses to run without the issue it was given", async () => {
  await assert.rejects(
    () =>
      submit.main({
        argv: [],
        root: tempDir(),
        out: { log: () => undefined },
        fetchPage: async () => null,
        today: "2026-12-31",
      }),
    /usage: submit_issue\.js --body-file FILE --author HANDLE --number N/,
  );
});

test("the form is one box and four buttons, sent to GitHub's own new-issue screen", () => {
  const html = pages.addPage(boardOf(), "https://example.org/new?x=1");
  assert.match(
    html,
    /<form class="submit" method="get" action="https:\/\/github\.com\/irvan-putra\/semat\/issues\/new" data-submit>/,
  );
  assert.match(
    html,
    /<input type="hidden" name="template" value="submit\.yml">/,
  );
  assert.match(html, /<input type="hidden" name="title" value="">/);
  assert.match(html, /assets\/submit\.js/);
  assert.match(html, /<input id="link" name="url" type="url" required/);
  assert.match(html, /name="category" value="tools" checked/);
  assert.match(html, /name="category" value="reading" required/);
  assert.match(html, /aria-label="Add a link">\+<\/a>/);
  assert.match(html, /<a href="\.\.\/guide\/#adding">Guide<\/a>/);
});

test("an entry with no description is a row without a line, and a page described by its title", () => {
  const bare = {
    slug: "an-entry",
    url: "https://example.org/a",
    title: "An entry",
    category: "tools",
    uploader: "eka",
    added: "2026-12-30",
  };
  const data = boardOf({ entries: [bare] });
  assert.deepEqual(board.validate(data), []);
  const index = pages.indexPage(data, "https://example.org/new");
  assert.doesNotMatch(index, /<p class="description">/);
  const page = pages.entryPage(
    data,
    data.entries[0],
    "https://example.org/new",
  );
  assert.doesNotMatch(page, /<p class="description">/);
  assert.match(
    page,
    /<meta name="description" content="An entry, a link on semat\.">/,
  );
});

test("a title that is the entry's own link is the stand-in a page's title replaces", async () => {
  const root = placeholderBoard();
  const file = path.join(root, "data", "entries", "a-link.json");
  const written = JSON.parse(fs.readFileSync(file, "utf8"));
  written.title = written.url;
  fs.writeFileSync(file, JSON.stringify(written));
  const filled = await repair.fillFromPage({
    root,
    fetchPage: async () =>
      '<title>From the page</title><meta name="description" content="And one">',
    write: true,
    today: "2026-12-31",
  });
  assert.deepEqual(filled.filled, [
    {
      file: "a-link.json",
      why: "title, description taken from the page",
      wrote: true,
    },
  ]);
  assert.equal(
    JSON.parse(fs.readFileSync(file, "utf8")).title,
    "From the page",
  );
});

test("a title that is the form's placeholder is refused, and the issue is told why", () => {
  assert.equal(submit.isPlaceholderTitle("[link]"), true);
  assert.equal(submit.isPlaceholderTitle("  [LINK] "), true);
  assert.equal(submit.isPlaceholderTitle(""), true);
  assert.equal(
    submit.isPlaceholderTitle("[link] Cross-origin resource sharing"),
    false,
  );
  assert.equal(submit.isPlaceholderTitle("https://example.org/a"), false);
});

test("an issue with no title writes nothing, and is left open for the person to fix", async () => {
  const root = boardDir();
  const result = await submit.run({
    root,
    title: "[link]",
    body: issueBody("https://example.org/a-page", "tools"),
    author: "eka",
    number: "19",
    today: "2026-12-31",
    fetchPage: async () => "<title>From the page</title>",
  });
  assert.equal(result.status, "untitled");
  assert.match(result.comment, /arrived without a title/);
  assert.match(result.comment, /https:\/\/vanipy\.com\/semat\/add\//);
  assert.match(result.comment, /the link field still has to be filled/);
  assert.deepEqual(fs.readdirSync(path.join(root, "data", "entries")), [
    "an-entry.json",
  ]);
});

test("the command takes the issue's title, and a placeholder one is answered and written nowhere", async () => {
  const root = boardDir();
  const dir = tempDir();
  const body = path.join(tempDir(), "issue.md");
  fs.writeFileSync(body, issueBody("https://example.org/a-page", "tools"));
  const said = [];
  const code = await submit.main({
    argv: [
      "--body-file",
      body,
      "--author",
      "eka",
      "--number",
      "19",
      "--title",
      "[link]",
      "--out",
      dir,
    ],
    root,
    out: { log: (line) => said.push(line) },
    fetchPage: async () => "<title>From the page</title>",
    today: "2026-12-31",
  });
  assert.equal(code, 0);
  assert.deepEqual(said, ["untitled: nothing written"]);
  assert.deepEqual(
    JSON.parse(fs.readFileSync(path.join(dir, "result.json"), "utf8")),
    {
      status: "untitled",
    },
  );
  assert.match(
    fs.readFileSync(path.join(dir, "comment.md"), "utf8"),
    /without a title/,
  );
  assert.equal(fs.existsSync(path.join(dir, "pr-title.txt")), false);
  assert.deepEqual(fs.readdirSync(path.join(root, "data", "entries")), [
    "an-entry.json",
  ]);
});

test("the form fills the issue's title from the link, on load, on every change and on submit", () => {
  const listeners = {};
  const link = {
    value: "  https://example.org/a  ",
    addEventListener: (name, fn) => {
      listeners[`link:${name}`] = fn;
    },
  };
  const title = { value: "" };
  const form = {
    querySelector: (selector) =>
      selector === 'input[name="url"]' ? link : title,
    addEventListener: (name, fn) => {
      listeners[`form:${name}`] = fn;
    },
  };
  const doc = {
    querySelector: (selector) =>
      selector === "form[data-submit]" ? form : null,
  };
  loadInBrowser(path.join(ROOT, "site", "assets", "submit.js"), doc);
  assert.equal(title.value, "https://example.org/a");
  link.value = "https://example.org/b";
  listeners["link:input"]();
  assert.equal(title.value, "https://example.org/b");
  title.value = "";
  listeners["form:submit"]();
  assert.equal(title.value, "https://example.org/b");
  assert.equal(global.sematSubmit.start({ querySelector: () => null }), null);
  const half = {
    querySelector: () => ({ querySelector: () => null }),
  };
  assert.equal(global.sematSubmit.start(half), null);
});

test("an entry's page draws the link's icon beside the title, and what it has when it has one of the two", () => {
  const both = boardOf({
    entries: [
      {
        slug: "an-entry",
        ...entry({
          favicon: "https://example.org/f.ico",
          image: "https://example.org/i.png",
        }),
      },
    ],
  });
  const full = pages.entryPage(
    both,
    both.entries[0],
    "https://example.org/new",
  );
  assert.match(
    full,
    /<h1><img class="favicon" src="https:\/\/example\.org\/f\.ico" alt="" width="16" height="16" data-drop-if-broken> An entry<\/h1>/,
  );
  assert.match(full, /class="thumb wide" src="https:\/\/example\.org\/i\.png"/);

  const imageOnly = boardOf({
    entries: [
      {
        slug: "an-entry",
        ...entry({ image: "https://example.org/i.png" }),
      },
    ],
  });
  const noIcon = pages.entryPage(
    imageOnly,
    imageOnly.entries[0],
    "https://example.org/new",
  );
  assert.doesNotMatch(noIcon, /class="favicon"/);
  assert.match(noIcon, /class="thumb wide"/);

  const iconOnly = boardOf({
    entries: [
      {
        slug: "an-entry",
        ...entry({ favicon: "https://example.org/f.ico" }),
      },
    ],
  });
  const noThumb = pages.entryPage(
    iconOnly,
    iconOnly.entries[0],
    "https://example.org/new",
  );
  assert.match(noThumb, /class="favicon"/);
  assert.doesNotMatch(noThumb, /class="thumb wide"/);
});

test("the pin is the owner's to set: nothing a submitter is offered mentions it", () => {
  // Irvan's decision on #32: pinning is his alone, so a person adding a link never meets it. The
  // mechanism stays (data/entries/bcindo.json sets it, board.js validates it, pages.js draws it),
  // and this is the guard that keeps it out of everything a submitter reads.
  const board = boardOf();
  const pagesToRead = {
    guide: pages.guidePage(board, "https://example.org/new"),
    add: pages.addPage(board, "https://example.org/new"),
  };
  for (const [name, html] of Object.entries(pagesToRead)) {
    assert.doesNotMatch(html, /pinned/i, `the ${name} page mentions pinning`);
  }
  const filesToRead = [
    "README.md",
    "AGENTS.md",
    "data/entry-template.json",
    ".github/ISSUE_TEMPLATE/submit.yml",
    ".github/PULL_REQUEST_TEMPLATE.md",
  ];
  for (const name of filesToRead) {
    const text = fs.readFileSync(path.join(ROOT, name), "utf8");
    assert.doesNotMatch(text, /pinned/i, `${name} mentions pinning`);
  }
});

test("a page's title carries the site's name when the two fit in a search result", () => {
  const html = pages.entryPage(boardOf(), boardOf().entries[0]);
  assert.match(html, /<title>An entry: semat<\/title>/);
});

test("a title that fills the tag keeps its whole name and loses the site's name", () => {
  const long =
    "Build the future with the Gemini API: New Year Virtual Hackathon";
  const data = boardOf({
    entries: [{ slug: "an-entry", ...entry({ title: long }) }],
  });
  const html = pages.entryPage(data, data.entries[0]);
  assert.ok(html.includes(`<title>${long}</title>`), html.slice(0, 300));
  assert.ok(!html.includes(": semat</title>"));
});

test("a person's page title follows the same rule", () => {
  const short = pages.personPage(boardOf(), board.personFor(boardOf(), "eka"));
  assert.match(short, /<title>Eka: semat<\/title>/);
  const long =
    "Andre Elausta the Second of His Name and Keeper of the Long Title";
  const data = boardOf({
    people: [{ handle: "eka", ...person({ name: long }) }],
  });
  const html = pages.personPage(data, board.personFor(data, "eka"));
  assert.ok(html.includes(`<title>${long}</title>`), html.slice(0, 300));
});

test("a person known by a GitHub and a LinkedIn lists both, GitHub first", () => {
  const data = boardOf({
    people: [
      {
        handle: "alifa-al-farizi",
        name: "Alifa Al Farizi",
        linkedin: "https://www.linkedin.com/in/alifaalfarizi",
        github: "alifaalfarizi",
      },
    ],
    entries: [{ slug: "an-entry", ...entry({ uploader: "alifa-al-farizi" }) }],
  });
  const html = pages.personPage(data, board.personFor(data, "alifa-al-farizi"));
  assert.match(html, /<p class="elsewhere">/);
  assert.match(
    html,
    /href="https:\/\/github\.com\/alifaalfarizi"[^>]*>GitHub<\/a> · <a href="https:\/\/www\.linkedin\.com\/in\/alifaalfarizi"[^>]*>LinkedIn<\/a>/,
  );
});

test("a person with a LinkedIn and no GitHub lists the LinkedIn alone", () => {
  const data = boardOf({
    people: [
      {
        handle: "alifa-al-farizi",
        name: "Alifa Al Farizi",
        linkedin: "https://www.linkedin.com/in/alifaalfarizi",
      },
    ],
    entries: [{ slug: "an-entry", ...entry({ uploader: "alifa-al-farizi" }) }],
  });
  const html = pages.personPage(data, board.personFor(data, "alifa-al-farizi"));
  assert.match(html, /<p class="elsewhere">/);
  assert.match(html, />LinkedIn<\/a>/);
  assert.doesNotMatch(html, />GitHub<\/a>/);
});

test("a linkedin field that is not an address on linkedin.com is refused by name", () => {
  const data = boardOf({
    people: [
      {
        handle: "eka",
        name: "Eka",
        linkedin: "https://example.org/in/eka",
      },
    ],
  });
  const problems = board.validate(data);
  assert.ok(
    problems.some((problem) =>
      problem.includes(
        "data/people/eka.json: the linkedin address is an https address on linkedin.com",
      ),
    ),
    problems.join("\n"),
  );
});

test("a person file may name a LinkedIn profile and nothing else", () => {
  const data = boardOf({
    people: [
      {
        handle: "eka",
        name: "Eka",
        linkedin: "https://www.linkedin.com/in/eka",
      },
    ],
  });
  assert.deepStrictEqual(board.validate(data), []);
});

test("a linkedin field that is not an address at all is refused by name", () => {
  const data = boardOf({
    people: [{ handle: "eka", name: "Eka", linkedin: "alifaalfarizi" }],
  });
  const problems = board.validate(data);
  assert.ok(
    problems.some((problem) =>
      problem.includes(
        "data/people/eka.json: the linkedin address is an https address on linkedin.com",
      ),
    ),
    problems.join("\n"),
  );
});

test("a linkedin address over plain http is refused by name", () => {
  const data = boardOf({
    people: [
      {
        handle: "eka",
        name: "Eka",
        linkedin: "http://www.linkedin.com/in/eka",
      },
    ],
  });
  const problems = board.validate(data);
  assert.ok(
    problems.some((problem) =>
      problem.includes(
        "data/people/eka.json: the linkedin address is an https address on linkedin.com",
      ),
    ),
    problems.join("\n"),
  );
});

test("the board's rows are drawn in a random order, pinned rows first", () => {
  const shuffle = require("./../site/assets/shuffle.js");
  const rows = [
    { name: "pinned-one", innerHTML: '<span class="pin">pinned</span>' },
    { name: "a", innerHTML: "a" },
    { name: "b", innerHTML: "b" },
  ];
  // A random source that always picks the first slot makes the answer exact: the two unpinned
  // rows swap, and the pinned row keeps the top.
  assert.deepStrictEqual(
    shuffle.order(rows, () => 0).map((row) => row.name),
    ["pinned-one", "b", "a"],
  );
});

test("the shuffle hands back a copy and leaves a list of one alone", () => {
  const shuffle = require("./../site/assets/shuffle.js");
  const rows = [{ name: "only", innerHTML: "only" }];
  const out = shuffle.shuffled(rows, () => 0);
  assert.deepStrictEqual(out, rows);
  assert.notStrictEqual(out, rows);
});

test("a page with the board on it is shuffled once, and a page without it is left alone", () => {
  const shuffle = require("./../site/assets/shuffle.js");
  const rows = [
    { name: "a", innerHTML: "a" },
    { name: "b", innerHTML: "b" },
  ];
  const list = {
    children: rows.slice(),
    appendChild(row) {
      const at = this.children.indexOf(row);
      if (at !== -1) this.children.splice(at, 1);
      this.children.push(row);
    },
  };
  // A board whose wrapper holds no <ul> is shuffled as the list itself, which is how the fake
  // above stands in for one.
  shuffle.start(
    {
      getElementById: (id) =>
        id === "entries" ? { querySelector: () => null, ...list } : null,
    },
    () => 0,
  );
  assert.deepStrictEqual(
    list.children.map((row) => row.name),
    ["b", "a"],
  );
  const other = { getElementById: () => null };
  assert.strictEqual(
    shuffle.start(other, () => 0),
    undefined,
  );
});

test("a row that can be asked for its pin marker is asked, rather than searched as text", () => {
  const shuffle = require("./../site/assets/shuffle.js");
  const rows = [
    {
      name: "pinned",
      querySelector: (selector) => (selector === ".pin" ? {} : null),
    },
    { name: "plain", querySelector: () => null },
  ];
  assert.deepStrictEqual(
    shuffle.order(rows, () => 0).map((row) => row.name),
    ["pinned", "plain"],
  );
});

test("the script shuffles the page it is loaded on, and does nothing where there is no board", () => {
  const rows = [
    { name: "a", innerHTML: "a" },
    { name: "b", innerHTML: "b" },
  ];
  const list = {
    children: rows.slice(),
    appendChild(row) {
      const at = this.children.indexOf(row);
      if (at !== -1) this.children.splice(at, 1);
      this.children.push(row);
    },
  };
  loadInBrowser(path.join(ROOT, "site", "assets", "shuffle.js"), {
    getElementById: (id) =>
      id === "entries" ? { querySelector: () => list } : null,
  });
  assert.strictEqual(list.children.length, 2);
  loadInBrowser(path.join(ROOT, "site", "assets", "shuffle.js"), {
    getElementById: () => null,
  });
});

test("a row says which repository it is, and a site row still says its own name", () => {
  const data = boardOf({
    entries: [
      {
        slug: "a-repo",
        ...entry({ url: "https://github.com/eka/recipe-for-buildings" }),
      },
      { slug: "a-site", ...entry({ url: "https://www.example.org/a-page" }) },
      { slug: "a-github-page", ...entry({ url: "https://github.com/eka" }) },
    ],
  });
  const html = pages.indexPage(data);
  assert.match(html, /github\.com\/eka\/recipe-for-buildings/);
  assert.match(html, /example\.org/);
  assert.match(html, /<span class="where">github\.com<\/span>/);
});

test("a person with a YouTube channel lists it beside the other profiles", () => {
  const data = boardOf({
    people: [
      {
        handle: "reynaldi-somantri",
        name: "Reynaldi Somantri",
        youtube: "https://www.youtube.com/@reynaldisomantri",
      },
    ],
    entries: [
      { slug: "an-entry", ...entry({ uploader: "reynaldi-somantri" }) },
    ],
  });
  const html = pages.personPage(
    data,
    board.personFor(data, "reynaldi-somantri"),
  );
  assert.match(
    html,
    /href="https:\/\/www\.youtube\.com\/@reynaldisomantri"[^>]*>YouTube<\/a>/,
  );
});

test("a youtube field that is not an address on youtube.com is refused by name", () => {
  const data = boardOf({
    people: [{ handle: "eka", name: "Eka", youtube: "https://vimeo.com/eka" }],
  });
  const problems = board.validate(data);
  assert.ok(
    problems.some((problem) =>
      problem.includes(
        "data/people/eka.json: the youtube address is an https address on youtube.com",
      ),
    ),
    problems.join("\n"),
  );
});

test("a youtube field that is not an address at all is refused by name", () => {
  const data = boardOf({
    people: [{ handle: "eka", name: "Eka", youtube: "reynaldisomantri" }],
  });
  assert.ok(
    board
      .validate(data)
      .some((problem) =>
        problem.includes(
          "the youtube address is an https address on youtube.com",
        ),
      ),
  );
});

test("a video's page offers a player, and every other page offers none", () => {
  const data = boardOf({
    entries: [
      {
        slug: "a-video",
        ...entry({ url: "https://www.youtube.com/watch?v=jbHYFRskupA" }),
      },
      { slug: "a-site", ...entry({ url: "https://example.org/a" }) },
    ],
  });
  const video = pages.entryPage(data, data.entries[0]);
  // The frame is in the page the build writes, so it is there when the page opens: no button and
  // no script stand between a reader and the video (Irvan, 1 January 2027).
  assert.match(
    video,
    /<iframe src="https:\/\/www\.youtube-nocookie\.com\/embed\/jbHYFRskupA"/,
  );
  assert.match(video, /title="The video"/);
  assert.doesNotMatch(video, /autoplay/);
  // No fixed width: a 560-pixel frame is wider than a phone and gets cut off there.
  assert.doesNotMatch(video, /width="[0-9]+"/);
  assert.doesNotMatch(video, /data-youtube-play/);
  const site = pages.entryPage(data, data.entries[1]);
  assert.doesNotMatch(site, /data-youtube-play/);
});

test("every shape of a YouTube address names the same video id", () => {
  const data = boardOf();
  const idOf = (url) => {
    const html = pages.entryPage(data, {
      ...data.entries[0],
      url,
    });
    const found = html.match(/youtube-nocookie\.com\/embed\/([^"]*)"/);
    return found === null ? null : found[1];
  };
  assert.strictEqual(idOf("https://youtu.be/jbHYFRskupA"), "jbHYFRskupA");
  assert.strictEqual(
    idOf("https://www.youtube.com/watch?v=jbHYFRskupA&t=10"),
    "jbHYFRskupA",
  );
  assert.strictEqual(
    idOf("https://m.youtube.com/watch?v=jbHYFRskupA"),
    "jbHYFRskupA",
  );
  assert.strictEqual(
    idOf("https://www.youtube.com/embed/jbHYFRskupA"),
    "jbHYFRskupA",
  );
  assert.strictEqual(
    idOf("https://www.youtube.com/shorts/jbHYFRskupA"),
    "jbHYFRskupA",
  );
  assert.strictEqual(idOf("https://www.youtube.com/@reynaldisomantri"), null);
  assert.strictEqual(idOf("https://youtu.be/"), null);
  assert.strictEqual(idOf("https://www.youtube.com/watch?v="), null);
  assert.strictEqual(idOf("not a url"), null);
});

test("the people page is shuffled by the same code as the board", () => {
  const data = boardOf({
    people: [
      { handle: "eka", name: "Eka" },
      { handle: "budi", name: "Budi" },
    ],
    entries: [
      { slug: "one", ...entry({ uploader: "eka" }) },
      {
        slug: "two",
        ...entry({ uploader: "budi", url: "https://example.org/b" }),
      },
    ],
  });
  const html = pages.peoplePage(data);
  assert.match(html, /<ul class="entries" data-shuffle>/);
});

test("a list marked data-shuffle is put in a random order, once", () => {
  const shuffle = require("./../site/assets/shuffle.js");
  const rows = [
    { name: "a", innerHTML: "a" },
    { name: "b", innerHTML: "b" },
    { name: "c", innerHTML: "c" },
  ];
  const people = {
    children: rows.slice(),
    appendChild(row) {
      const at = this.children.indexOf(row);
      if (at !== -1) this.children.splice(at, 1);
      this.children.push(row);
    },
  };
  const doc = {
    getElementById: () => null,
    querySelectorAll: (selector) =>
      selector === "[data-shuffle]" ? [people] : [],
  };
  assert.deepStrictEqual(shuffle.lists(doc), [people]);
  shuffle.start(doc, () => 0);
  assert.deepStrictEqual(
    people.children.map((row) => row.name),
    ["b", "c", "a"],
  );
});

test("the board and a marked list on the same page are both shuffled, and neither twice", () => {
  const shuffle = require("./../site/assets/shuffle.js");
  const makeList = (names) => ({
    children: names.map((name) => ({ name, innerHTML: name })),
    appendChild(row) {
      const at = this.children.indexOf(row);
      if (at !== -1) this.children.splice(at, 1);
      this.children.push(row);
    },
  });
  const board = makeList(["x", "y"]);
  const people = makeList(["p", "q"]);
  const doc = {
    getElementById: (id) =>
      id === "entries" ? { querySelector: () => board } : null,
    querySelectorAll: () => [board, people],
  };
  assert.deepStrictEqual(shuffle.lists(doc), [board, people]);
  shuffle.start(doc, () => 0);
  assert.deepStrictEqual(
    board.children.map((r) => r.name),
    ["y", "x"],
  );
  assert.deepStrictEqual(
    people.children.map((r) => r.name),
    ["q", "p"],
  );
});

test("a page whose document cannot be queried for marked lists still shuffles its board", () => {
  const shuffle = require("./../site/assets/shuffle.js");
  const board = {
    children: [
      { name: "a", innerHTML: "a" },
      { name: "b", innerHTML: "b" },
    ],
    appendChild(row) {
      const at = this.children.indexOf(row);
      if (at !== -1) this.children.splice(at, 1);
      this.children.push(row);
    },
  };
  const doc = { getElementById: () => ({ querySelector: () => board }) };
  assert.deepStrictEqual(shuffle.lists(doc), [board]);
});

test("an asset's version comes from its bytes, so a changed file gets a new address", () => {
  const dir = tempDir();
  fs.writeFileSync(path.join(dir, "one.js"), "same bytes");
  fs.writeFileSync(path.join(dir, "two.js"), "same bytes");
  fs.writeFileSync(path.join(dir, "three.js"), "other bytes");
  assert.equal(
    pages.assetVersion(dir, "one.js"),
    pages.assetVersion(dir, "two.js"),
  );
  assert.notEqual(
    pages.assetVersion(dir, "one.js"),
    pages.assetVersion(dir, "three.js"),
  );
  assert.match(pages.assetVersion(dir, "one.js"), /^[0-9a-f]{8}$/);
});

test("every asset a page loads is addressed by its own version", () => {
  const assets = fs.readdirSync(path.join(ROOT, "site", "assets")).sort();
  const html = pages.indexPage(
    boardOf({ people: [], entries: [{ slug: "an-entry", ...entry() }] }),
  );
  for (const name of assets) {
    assert.ok(
      html.includes(
        `assets/${name}?v=${pages.assetVersion(path.join(ROOT, "site", "assets"), name)}`,
      ),
      `${name} is loaded without its version`,
    );
  }
});

test("a link that carries a query string still resolves to the file on disk", () => {
  const outDir = tempDir();
  fs.mkdirSync(path.join(outDir, "assets"));
  fs.writeFileSync(path.join(outDir, "assets", "site.css"), "body{}");
  fs.writeFileSync(
    path.join(outDir, "index.html"),
    '<link rel="stylesheet" href="assets/site.css?v=1234abcd">',
  );
  assert.deepEqual(checks.checkSiteLinks(outDir).problems, []);
});

test("a category page and a person page each mark their entry list for the shuffle", () => {
  const data = boardOf({
    people: [{ handle: "eka", name: "Eka" }],
    entries: [
      { slug: "an-entry", ...entry() },
      { slug: "another-entry", ...entry({ url: "https://example.test/two" }) },
    ],
  });
  const category = pages.categoryPage(data, data.categories[0], "");
  const person = pages.personPage(data, data.people[0], "");
  assert.match(category, /<ul class="entries" data-shuffle>/);
  assert.match(person, /<ul class="entries" data-shuffle>/);
});

test("the category list is written from the data, once", () => {
  const cats = [
    { slug: "tools", description: "apps, libraries, services" },
    { slug: "games", description: "toys, demos, simulators" },
  ];
  assert.equal(
    categories.block(cats),
    "- `tools`: apps, libraries, services.\n- `games`: toys, demos, simulators.",
  );
  const md = `before\n${categories.START}\nstale\n${categories.END}\nafter`;
  assert.equal(
    categories.replaceBlock(md, cats),
    `before\n${categories.START}\n\n${categories.block(cats)}\n\n${categories.END}\nafter`,
  );
  assert.equal(categories.replaceBlock("no markers here", cats), null);
  assert.equal(
    categories.replaceBlock(`${categories.END}\n${categories.START}`, cats),
    null,
  );
  const yml = `  ${categories.YAML_START}\n  old\n  ${categories.YAML_END}\nnext`;
  const out = categories.replaceYamlBlock(yml, cats);
  assert.match(
    out,
    /description: "tools: apps, libraries, services\. games: toys, demos, simulators\."/,
  );
  assert.match(out, /- tools\n {8}- games/);
  assert.equal(categories.replaceYamlBlock("nothing", cats), null);
  assert.equal(
    categories.replaceYamlBlock(
      `${categories.YAML_END}${categories.YAML_START}`,
      cats,
    ),
    null,
  );
});

test("a hand-written category count or list is caught, and the fixed wording is not", () => {
  const slugs = ["tools", "games", "reading", "events", "community"];
  assert.deepEqual(categories.hardcoded("one of the four categories", slugs), [
    "four categor",
  ]);
  assert.deepEqual(categories.hardcoded("five categories", slugs), [
    "five categor",
  ]);
  assert.deepEqual(categories.hardcoded("tools, games", slugs), [
    "tools, games",
  ]);
  assert.deepEqual(
    categories.hardcoded("one of the categories below", slugs),
    [],
  );
  assert.deepEqual(categories.hardcoded("tools for the games", slugs), []);
  assert.deepEqual(categories.hardcoded("tools, games", ["tools"]), []);

  // The exact line Irvan pointed at, which the first version of this rule read straight past
  // because the slugs were backticked: "still outdated", AGENTS.md, 1 January 2027.
  const pointed =
    "- `category`: required, one of `tools`, `reading`, `events`, `community`. A judgement rather than a fact: pick one and let the person you are working for agree.";
  assert.deepEqual(categories.hardcoded(pointed, slugs), [
    "`tools`, `reading`",
  ]);
  assert.deepEqual(categories.hardcoded("pick one of tools and games", slugs), [
    "tools and games",
  ]);
  // Prose that happens to contain two slugs is not a list, and must not be refused.
  assert.deepEqual(
    categories.hardcoded("Install dev tools, and open the games folder", slugs),
    [],
  );
});

test("the categories check reads the repository, and says which file writes the list by hand", () => {
  const root = tempDir();
  fs.mkdirSync(path.join(root, "data"));
  fs.mkdirSync(path.join(root, ".github", "ISSUE_TEMPLATE"), {
    recursive: true,
  });
  fs.writeFileSync(
    path.join(root, "data", "categories.json"),
    JSON.stringify([
      { slug: "tools", description: "apps" },
      { slug: "games", description: "games" },
    ]),
  );
  fs.writeFileSync(
    path.join(root, "AGENTS.md"),
    `${categories.START}\n${categories.END}\n`,
  );
  fs.writeFileSync(
    path.join(root, ".github", "ISSUE_TEMPLATE", "submit.yml"),
    `  ${categories.YAML_START}\n  ${categories.YAML_END}\n`,
  );
  fs.writeFileSync(path.join(root, "notes.md"), "one of the four categories\n");
  fs.mkdirSync(path.join(root, "node_modules"));
  fs.writeFileSync(
    path.join(root, "node_modules", "skipped.md"),
    "four categories\n",
  );

  const scanned = checkCategories
    .files(root)
    .map((f) => path.relative(root, f))
    .sort();
  assert.deepEqual(scanned, [
    ".github/ISSUE_TEMPLATE/submit.yml",
    "AGENTS.md",
    "data/categories.json",
    "notes.md",
  ]);

  const stale = checkCategories.refresh(root, [], checkCategories.BLOCKS[0]);
  assert.notEqual(stale.after, stale.before);
  assert.equal(
    checkCategories.refresh(root, [], {
      path: "notes.md",
      rewrite: () => null,
    }),
    null,
  );
});

test("the categories check passes on this repository, and refuses a file that counts them", () => {
  const root = path.join(__dirname, "..");
  const before = fs.readFileSync(path.join(root, "AGENTS.md"), "utf8");
  fs.writeFileSync(path.join(root, "notes.md"), "There are four categories.\n");
  try {
    const said = spawnSync(
      process.execPath,
      [path.join(root, "tools", "check_categories.js")],
      {
        cwd: root,
        encoding: "utf8",
      },
    );
    assert.equal(said.status, 1, said.stdout + said.stderr);
    assert.match(
      said.stderr,
      /notes\.md: writes the category list out by hand/,
    );
  } finally {
    fs.rmSync(path.join(root, "notes.md"));
    fs.writeFileSync(path.join(root, "AGENTS.md"), before);
  }
  const ok = spawnSync(
    process.execPath,
    [path.join(root, "tools", "check_categories.js")],
    {
      cwd: root,
      encoding: "utf8",
    },
  );
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(
    ok.stdout,
    new RegExp(
      `${
        JSON.parse(
          fs.readFileSync(path.join(root, "data", "categories.json"), "utf8"),
        ).length
      } categories in data/categories\\.json, 0 problem\\(s\\)`,
    ),
  );
});

test("the categories check rewrites a stale block, and names a document that has none", () => {
  const root = path.join(__dirname, "..");
  const agents = path.join(root, "AGENTS.md");
  const submit = path.join(root, ".github", "ISSUE_TEMPLATE", "submit.yml");
  const agentsBefore = fs.readFileSync(agents, "utf8");
  const submitBefore = fs.readFileSync(submit, "utf8");
  const stale = agentsBefore.replace(
    /(<!-- categories:start -->\n)[\s\S]*?(<!-- categories:end -->)/,
    "$1- `tools`: out of date.\n$2",
  );
  assert.notEqual(stale, agentsBefore, "the block did not look stale");
  fs.writeFileSync(agents, stale);
  try {
    const said = spawnSync(
      process.execPath,
      [path.join(root, "tools", "check_categories.js"), "--write"],
      { cwd: root, encoding: "utf8" },
    );
    assert.equal(said.status, 0, said.stdout + said.stderr);
    assert.match(said.stdout, /rewrote the generated block in AGENTS\.md/);
    assert.equal(fs.readFileSync(agents, "utf8"), agentsBefore);
  } finally {
    fs.writeFileSync(agents, agentsBefore);
    fs.writeFileSync(submit, submitBefore);
  }

  const noBlock = path.join(root, "AGENTS.md");
  const withBlock = fs.readFileSync(noBlock, "utf8");
  fs.writeFileSync(
    noBlock,
    withBlock.replace(/<!-- categories:(start|end) -->\n?/g, ""),
  );
  try {
    const said = spawnSync(
      process.execPath,
      [path.join(root, "tools", "check_categories.js")],
      {
        cwd: root,
        encoding: "utf8",
      },
    );
    assert.equal(said.status, 1, said.stdout + said.stderr);
    assert.match(
      said.stderr,
      /AGENTS\.md: no .* block, so its category list cannot be kept true/,
    );
  } finally {
    fs.writeFileSync(noBlock, withBlock);
  }
});
