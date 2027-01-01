# Adding a link, and adding a person

An entry is one file, and the review of the change that adds it is the approval: nothing lands on
the board without a person reading it.

What a file must contain, the categories and what each one means, and a prompt to hand an
assistant are on the site at <https://vanipy.com/semat/guide/>, and the same rules are in
[AGENTS.md](AGENTS.md) for an assistant to read directly. This file is the part the guide does not
carry: what happens when you press the button, and what the repository asks of a change.

**Add a link** on the board opens the form: one box for the link and a button for each category
category. Pressing submit sends you to GitHub's own new-issue screen with the link, the title and
the category already in it, so there is nothing to type there, and pressing submit is the whole
submission. `.github/workflows/submit.yml`
reads the page once, writes the entry file and opens a pull request with your handle on it, so
there is no file name to choose and no fields to fill in.

Writing the file by hand is the short alternative, for anything the form cannot say. The adding
section of the guide links GitHub's new-file page in `data/entries/` with the entry skeleton
already in the box, from `data/entry-template.json`, and gives the file a name of its own, like
`entry-2026-12-30-7k2m.json`, so two people never land on the same path. Renaming it to something
readable is optional.

What GitHub does next with a hand-written file depends on your access, and it decides rather than
we do. With write access to the repository the editor saves straight to `main`, which is the owner's
path and a commit rather than a pull request. Without it GitHub forks the repository and opens a
pull request for you, and the review and the checks happen there. That is the path almost everyone
takes.

A profile in `data/people/` is optional. An entry that names a handle with no profile still builds:
the person appears on the board under their handle until they write one.

1. Add the entry: the form does it, or `data/entries/<slug>.json` in the shape the guide page
   shows. The slug is the file name.
2. A profile is optional: `data/people/<handle>.json` adds a real name, a sentence about them and
   their own links. Without one the entry appears under the handle it names. Nothing needs adding
   for the card's image and icon: a submission reads them with the rest of the page, and a
   hand-written entry has them read once, when it lands.
3. `npm run check` runs on the change: the entry has to pass every rule in `tools/lib/board.js`, and
   the site has to build. A pull request shows that as the checks on it.

A sales link, a referral link, or a page nobody can open without an account is closed rather than
merged.

## Adding a contributor

`CONTRIBUTORS` at the root is the list of people whose commits this repository carries, and the
push guard in `ci/push.sh` and patuh's identity check both allow an address written there, and
refuse one nobody wrote. So a pull request from someone new needs one entry added before it merges.

1. Before merging, the maintainer, or an agent acting for him, adds the entry to `CONTRIBUTORS` in
   the file's shape: `N:` the name their commits carry, `E:` the address they carry, `D:` what they
   contributed and where the record of it is, which is the pull request. That commit goes on `main`.
2. The merge then lands green.

If that step is skipped, the push that carries their work is red on the identity gate, and
`.github/workflows/contributors.yml` records the author from that push in its own follow-up commit,
so the next push is green. That is the backstop, not the normal path.

<!-- patuh:conventions begin -->

## Conventions every commit and issue here follows

Generated from [conventions.json](https://github.com/irvan-putra/patuh/blob/main/conventions.json) by `tools/conventions_doc.py`. Do not edit this section by hand: patuh fails a repository whose copy has drifted.

### The commit subject

`<type>: <what changed> (#12)` - the kind of work, then the change in a few words, then the issue number it belongs to.

- Types: `bug`, `feature`, `test`, `docs`, `chore`, `refactor`.
- A commit that cannot carry the number in its subject links the issue in its body.
- The issue exists before the work starts, and the work stays on the issue it names.

### The issue body

Four lines at the top, then the detail:

```text
Type: bug
From: where this came from, with the date
Why later: what has to happen first, or Standalone: yes
Follows: #12
```

- `Type:` one of `bug`, `feature`, `test`, `docs`, `chore`, `refactor`.
- `From:` who asked and when, in his words where they exist.
- `Why later:` what has to happen first, or `Follows: #N` when it continues another issue; `Standalone: yes` when it waits on nothing.

### How a claim is supported

Every issue carries at least one of these, on its own line:

- `MEASURED: <claim> - <source>` - it was measured, and the source is named and required.
- `ARGUED: <claim>` - it rests on an argument, and the argument is in the body.
- `ASSUMED: <claim>` - it rests on an assumption.

An assumption is never the only support: an issue carried by `ASSUMED` alone is not support.

### The identity a commit carries

Every commit here is authored and committed by `irvan-putra <irvan.putra@gmail.com>`. Nothing else: an address nobody here owns is refused by the push guard and by patuh's identity check, and a commit that carries one is rewritten.

A fresh clone sets the repository's own identity before the first commit: `git config user.name irvan-putra` and `git config user.email irvan.putra@gmail.com`, in that clone, once. A machine-wide default is not an answer and is how a wrong committer gets in: on 31 December 2026 the working box carried a system-wide git config that supplied the agent's own identity, and every commit made without a repository-local identity took it. Read the author and the committer back before every push, not only after a rebase.

<!-- patuh:conventions end -->
