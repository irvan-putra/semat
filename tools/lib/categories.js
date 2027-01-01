// The categories are data. Anything that names them or counts them is generated from
// data/categories.json, because a hand-written list is what let "one of the four" survive after Games
// made it five (Irvan, 1 January 2027: "still say one of the four ... and i don't know what else,
// please recheck"). The list lives in one file; the guide draws its table from it at build time, and
// the one document that spells the list out carries a generated block that this module writes.
"use strict";

const START = "<!-- categories:start -->";
const END = "<!-- categories:end -->";
const YAML_START = "# categories:start";
const YAML_END = "# categories:end";
// "one of the categories" is how the fixed sentences read, so "one" is not counted: a count
// written by hand is two or more, and "one of the four" is caught by the "four".
const COUNT_WORDS = "two|three|four|five|six|seven|eight|nine|ten";

/**
 * The list as markdown: one line per category, in the order the data has them.
 * @param {{slug: string, description: string}[]} categories
 */
function block(categories) {
  return categories
    .map((category) => `- \`${category.slug}\`: ${category.description}.`)
    .join("\n");
}

/**
 * The document with its generated block rewritten. Null when the document carries no block, or
 * carries its markers in the wrong order, which is a document this cannot keep true.
 * @param {string} markdown
 * @param {{slug: string, description: string}[]} categories
 */
function replaceBlock(markdown, categories) {
  const start = markdown.indexOf(START);
  const end = markdown.indexOf(END);
  if (start === -1 || end === -1 || end < start) return null;
  // A blank line after the marker, because a markdown list directly under an HTML comment is
  // reformatted by prettier and the two would then disagree on every run.
  return (
    markdown.slice(0, start + START.length) +
    "\n\n" +
    block(categories) +
    "\n\n" +
    markdown.slice(end)
  );
}

/**
 * A list or a count written out by hand: "one of the four categories", or two category names in a
 * row. Both are what the next category makes wrong, so both are refused.
 * @param {string} text
 * @param {string[]} slugs
 */
function hardcoded(text, slugs) {
  const found = [];
  const counted = new RegExp(
    `\\b(?:${COUNT_WORDS})\\s+(?:of\\s+the\\s+)?categor`,
    "i",
  ).exec(text);
  if (counted) found.push(counted[0]);
  if (slugs.length > 1) {
    // A list of slugs, however it is punctuated: with a backtick round each name ("`tools`, `reading`"),
    // with a comma or "and", and in any case. Two names in a row is the shape that goes stale, and the
    // backticks are exactly what the first version missed (Irvan, 1 January 2027: "still outdated",
    // pointing at AGENTS.md's `category` line, which the bare-name rule read straight past). \x60 is a
    // backtick, written this way so the rule itself needs no escaping.
    const names = slugs.join("|");
    const listed = new RegExp(
      `[\x60]?(?:${names})[\x60]?\\s*(?:,|and)\\s*[\x60]?(?:${names})[\x60]?`,
      "i",
    ).exec(text);
    if (listed) found.push(listed[0]);
  }
  return found;
}

/**
 * The submission form's dropdown, as YAML: one description line naming every category and what goes
 * there, then one option per slug. GitHub's form schema has no element that reads a file, so this is
 * the one place the list has to be written down - and it is written from the data, not by hand, which
 * is why the form offered four choices while the board had five.
 * @param {{slug: string, description: string}[]} categories
 */
function yamlBlock(categories) {
  const described = categories
    .map((category) => `${category.slug}: ${category.description}`)
    .join(". ");
  const options = categories
    .map((category) => `        - ${category.slug}`)
    .join("\n");
  return `      description: "${described}."\n` + "      options:\n" + options;
}

/**
 * The same rewrite for a document whose markers are YAML comments.
 * @param {string} text
 * @param {{slug: string, description: string}[]} categories
 */
function replaceYamlBlock(text, categories) {
  const start = text.indexOf(YAML_START);
  const end = text.indexOf(YAML_END);
  if (start === -1 || end === -1 || end < start) return null;
  return (
    text.slice(0, start + YAML_START.length) +
    "\n" +
    yamlBlock(categories) +
    "\n      " +
    text.slice(end)
  );
}

module.exports = {
  START,
  END,
  YAML_START,
  YAML_END,
  block,
  hardcoded,
  replaceBlock,
  replaceYamlBlock,
  yamlBlock,
};
