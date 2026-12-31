# semat

Semat is a web board for a group's shared links, built because a busy chat scrolls its best finds
away. Anyone in the group adds a link, and semat keeps it in one place with a place for feedback
underneath. Nothing appears on the board until someone approves it, so shop links and spam never
land. The entries can be read as one list, with each entry's category beside its date, or by who
posted them. The chat stays the conversation; semat is the record that does not get buried.

The board: <https://vanipy.com/semat/>, published by GitHub Pages from every push to `main`
(`.github/workflows/pages.yml`). The address is the custom domain the account's Pages site already
carries, so no per-repository setting is involved.

## Adding a link

An entry is one small file in `data/entries/`, and it is as close to a link as we can make it: a
link, what the thing is, which of the four categories it belongs to, and who added it. There is no
date to write, because the commit that adds the file is the date. The entry arrives as a pull
request, and the review is the approval.

The file's shape, the fields, the categories and what each one means are on the site at
[vanipy.com/semat/g](https://vanipy.com/semat/g/), with a prompt to copy if an assistant is doing
the typing. [AGENTS.md](AGENTS.md) is the same rules written for an assistant to read directly.

## Where everything else lives

- `data/` is the whole board: one JSON file per entry, one per person, the categories, and the
  merges. `tools/build_site.js` turns it into `_site/`, one page for the board, one per category,
  one per person and one per entry. No framework and no runtime service.
- **Merging two entries**: one record in `data/merges.json`, added by a pull request like an
  entry. The entries themselves are not touched, so a merge cannot break a link already shared,
  and an unmerge restores nothing because nothing was overwritten.
- **Comments**: each entry page carries an [utterances](https://utteranc.es) box, which turns a
  signed-in commenter into an issue here labelled `feedback`. A commenter needs a GitHub account.
- **The counter**: one number per page, counted by [GoatCounter](https://www.goatcounter.com) and
  drawn by `site/assets/counts.js`, with the click counted on the link itself.
- **Checks**: `npm run check` runs every one of them, in the order `package.json` lists, and CI
  runs the same list. A board with a problem in it is not built at all.
- **Identity**: `ci/push.sh` refuses to publish a commit that carries an address neither
  `MAINTAINERS` nor `CONTRIBUTORS` names. Nothing here installs a hook that changes what a commit
  is.

## Roadmap

One line per open item, each pointing at the issue that carries it: what it says, what done looks
like, and what is still open to decide.

- [#3 Turn a pasted chat message into an entry file](https://github.com/irvan-putra/semat/issues/3)
- [#4 Publish the whole board as one JSON file](https://github.com/irvan-putra/semat/issues/4)
- [#5 Narrow the board by typing in it](https://github.com/irvan-putra/semat/issues/5)
- [#6 CONTRIBUTING.md carries two top-level headings, so the deploy cannot build](https://github.com/irvan-putra/semat/issues/6)
- [#7 The accent colour is declared after the heading rule it overrides](https://github.com/irvan-putra/semat/issues/7)
- [#8 yamllint reads the dependencies npm install puts at the root](https://github.com/irvan-putra/semat/issues/8)
- [#9 The repository has no package-lock.json, so npm resolves the tree on every run](https://github.com/irvan-putra/semat/issues/9)
- [#10 The README says the board goes live after a click that does not exist](https://github.com/irvan-putra/semat/issues/10)
- [#12 Entries that cannot collide, and cards that fill themselves from the page they link to](https://github.com/irvan-putra/semat/issues/12)
- [#14 A list as dense as Hacker News, and a merge between two entries](https://github.com/irvan-putra/semat/issues/14): the plan is at <https://vanipy.com/kaji/semat-density-and-merge/>
- [#15 An entry should be a URL, and everything else derived](https://github.com/irvan-putra/semat/issues/15): his idea, recorded and not started

## AI

This repository is built with AI assistance at Irvan's direction, and not everything in it has
been reviewed by him. [AI-DECLARATION.md](AI-DECLARATION.md) says what that means. The rules a
commit and an issue here follow are in [CONTRIBUTING.md](CONTRIBUTING.md).
