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

## Where it stands

**Built.** The board as one dense list, pinned first, with each row's site, description, person,
date and category. Merges, so two entries about the same thing show as one row and either can be
taken back out. An **Add an entry** button that opens a ready-made pull request, with file names
that cannot collide and cards that fill themselves from the page they link to. An entry's date
taken from the commit that added its file rather than typed, and a handle checked against GitHub's
format. The guide page and [AGENTS.md](AGENTS.md), so a person or their assistant knows what a file
must contain. A count of opens per page and per link.

**Open.** The two things left, each with its own issue.

- [#15 An entry should be a URL, and everything else derived](https://github.com/irvan-putra/semat/issues/15): his idea. The title and description come from the page's own meta tags, the uploader from the commit author, and a small model suggests a category for the pull request to agree. Where the fetch happens, and what a page with no usable tags does, are the questions still open on it.
- [#16 Unmerge two entries from the page, not only by editing the file](https://github.com/irvan-putra/semat/issues/16): the other half of the merge work. A merge is a record in `data/merges.json` today, so taking one back means editing that file.

**Ruled out.** A weekly check of every link, which would have the board reaching into other
people's servers on a schedule. He does not want that, so a dead link is fixed by whoever notices
it. [#2](https://github.com/irvan-putra/semat/issues/2) is closed as not planned rather than
postponed.

The detail behind each of these is the issue, not this file. The plan for the dense list and the
merge was written on a page in Kaji, and that page is gone: what it decided now lives in
[#14](https://github.com/irvan-putra/semat/issues/14) and in the code that came out of it.

## AI

This repository is built with AI assistance at Irvan's direction, and not everything in it has
been reviewed by him. [AI-DECLARATION.md](AI-DECLARATION.md) says what that means. The rules a
commit and an issue here follow are in [CONTRIBUTING.md](CONTRIBUTING.md).
