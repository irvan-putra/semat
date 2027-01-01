# semat

Semat is a web board for a group's shared links, built because a busy chat scrolls its best finds
away. Anyone in the group adds a link in one box, and semat keeps it in one place with a place for
feedback underneath. Nothing appears on the board until someone approves it, so shop links and spam never
land. The entries can be read as one list, with each entry's category beside its date, or by who
posted them. The chat stays the conversation; semat is the record that does not get buried.

The board: <https://vanipy.com/semat/>, published by GitHub Pages from every push to `main`
(`.github/workflows/pages.yml`). The address is the custom domain the account's Pages site already
carries, so no per-repository setting is involved.

## Adding a link

Paste the link into one box at [vanipy.com/semat/add](https://vanipy.com/semat/add/) and pick one of
the four categories. That is the whole submission: the form fills the issue's title from the link,
so there is nothing to type on GitHub's screen either, and the board reads the page's own title,
description, picture and icon, writes the entry, and opens a pull request with your GitHub handle on
it. The review of that pull request is the approval.

The file is still the record, and writing it by hand is the short alternative for anything the form
cannot say: a link, what the thing is, which of the four categories it belongs to, and who added it,
in `data/entries/`. There is no date to write, because the commit that adds the file is the date.
The shape, the fields, the categories and a prompt to copy are on the site at
[vanipy.com/semat/guide](https://vanipy.com/semat/guide/), and [AGENTS.md](AGENTS.md) is the same rules
written for an assistant to read directly.

## The workflows

- `code-checks`: the tests, the coverage gate and the linters, on every push and every pull request.
- `submit`: a submitted link becomes an entry file and a pull request, with one read of the page.
- `repair-entries`: after a merge, an entry that overwrote another gets a name of its own, and a
  hand-written entry takes its title, description, picture and icon from the page once.
- `pages`: publishes the board from every push to `main`.
- `contributors`: records the author of a contribution when it lands.
- `codeql`: GitHub's security scan.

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

## Where it stands

**Built.** The board as one dense list, with each row's site, description, person, date and
category. One box to submit a link: the form asks for the link and one of the four
categories, and a workflow reads the page, writes the entry and opens the pull request
([#19](https://github.com/irvan-putra/semat/issues/19)). Cards that fill themselves from the page
they link to, an entry's date taken from the commit that added its file rather than typed, and a
handle checked against GitHub's format. Merges, so two entries about the same thing show as one row,
and the way out of a merge on the entry's own page
([#16](https://github.com/irvan-putra/semat/issues/16)). The guide page and
[AGENTS.md](AGENTS.md), so a person or their assistant knows what a file must contain. A count of
opens per page and per link.

**Open.** Nothing open right now. What is settled stays on its issue rather than here: an entry is
a URL with everything else derived from the page
([#15](https://github.com/irvan-putra/semat/issues/15)), the guide page and [AGENTS.md](AGENTS.md)
say what a file must contain ([#17](https://github.com/irvan-putra/semat/issues/17)).

**Ruled out.** A weekly check of every link, which would have the board reaching into other
people's servers on a schedule. He does not want that, so a dead link is fixed by whoever notices
it. [#2](https://github.com/irvan-putra/semat/issues/2) is closed as not planned rather than
postponed.

The detail behind each of these is the issue, not this file.

## AI

This repository is built with AI assistance at Irvan's direction, and not everything in it has
been reviewed by him. [AI-DECLARATION.md](AI-DECLARATION.md) says what that means. The rules a
commit and an issue here follow are in [CONTRIBUTING.md](CONTRIBUTING.md).
