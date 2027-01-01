#!/usr/bin/env node
// The categories are written once. This fails when anything writes them out by hand again.
//
//     node tools/check_categories.js          # fail on a stale block or a hand-written list
//     node tools/check_categories.js --write  # rewrite the generated block in AGENTS.md
//
// The list itself lives in data/categories.json. The guide draws its table from that data at build
// time, so it cannot be out of date; the one document that spells the list out carries a generated
// block, and this keeps it true. A sentence that counts the categories ("one of the four") or names
// two of them in a row is the other way the list gets copied, and it is what Games made wrong, so it
// is refused by name and line (Irvan, 1 January 2027: "i don't know what else, please recheck").
const fs = require("node:fs");
const path = require("node:path");

const {
  hardcoded,
  replaceBlock,
  replaceYamlBlock,
  START,
  END,
} = require("./lib/categories");

const ROOT = path.join(__dirname, "..");
const SKIP = new Set(["node_modules", "_site", ".git", "coverage"]);
const EXEMPT = new Set([
  "data/categories.json",
  "tools/lib/categories.js",
  "tools/check_categories.js",
  "tools/unit_tests.js",
]);
const SCANNED = /\.(?:md|js|json|html|yml|yaml)$/;

/** Every file under the repository that a person reads or the build runs. */
function files(dir, out = []) {
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(item.name)) continue;
    const full = path.join(dir, item.name);
    if (item.isDirectory()) files(full, out);
    else if (SCANNED.test(item.name)) out.push(full);
  }
  return out;
}

/** The documents that carry a generated block: the one that spells the list out, and the submission
 * form, whose dropdown is the only place GitHub's schema makes the list be written down. */
const BLOCKS = [
  { path: "AGENTS.md", rewrite: replaceBlock, markers: `${START} ... ${END}` },
  {
    path: ".github/ISSUE_TEMPLATE/submit.yml",
    rewrite: replaceYamlBlock,
    markers: "# categories:start ... # categories:end",
  },
];

/** One document's block, rewritten, or null when it carries none. */
function refresh(root, categories, block) {
  const file = path.join(root, block.path);
  const before = fs.readFileSync(file, "utf8");
  const after = block.rewrite(before, categories);
  return after === null ? null : { file, before, after, block };
}

function main(argv) {
  const write = argv.includes("--write");
  const categories = JSON.parse(
    fs.readFileSync(path.join(ROOT, "data", "categories.json"), "utf8"),
  );
  const slugs = categories.map((category) => category.slug);
  const problems = [];

  for (const block of BLOCKS) {
    const doc = refresh(ROOT, categories, block);
    if (doc === null) {
      problems.push(
        `${block.path}: no ${block.markers} block, so its category list cannot be kept true`,
      );
    } else if (doc.after !== doc.before) {
      if (write) {
        fs.writeFileSync(doc.file, doc.after);
        console.log(`categories: rewrote the generated block in ${block.path}`);
      } else {
        problems.push(
          `${block.path}: the category block is stale; run \`npm run categories --write\``,
        );
      }
    }
  }

  for (const file of files(ROOT)) {
    const rel = path.relative(ROOT, file).split(path.sep).join("/");
    if (EXEMPT.has(rel)) continue;
    const text = fs.readFileSync(file, "utf8");
    const found = hardcoded(text, slugs);
    for (const phrase of found) {
      problems.push(
        `${rel}: writes the category list out by hand ("${phrase}")`,
      );
    }
  }

  for (const problem of problems) console.error(problem);
  console.log(
    `categories: ${categories.length} categories in data/categories.json, ${problems.length} problem(s)`,
  );
  return problems.length === 0 ? 0 : 1;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { BLOCKS, files, main, refresh };
