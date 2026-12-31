#!/usr/bin/env node
// The workflow that turns a submitted issue into an entry, as one command:
//
//   node tools/submit_issue.js --body-file issue.md --author handle --number 19 --out /tmp/out
//
// It writes the entry file and, in --out, the four things the workflow says next: result.json,
// comment.md, pr-title.txt and pr-body.md. The workflow is what pushes the branch and opens the
// pull request; nothing here talks to GitHub.
"use strict";

const path = require("path");

const { main } = require("./lib/submit");
const { fetchPage } = require("./repair_entries");

if (require.main === module) {
  main({
    argv: process.argv.slice(2),
    root: path.join(__dirname, ".."),
    out: console,
    fetchPage,
    today: new Date().toISOString().slice(0, 10),
  }).then((code) => {
    process.exitCode = code;
  });
}
