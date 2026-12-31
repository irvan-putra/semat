# semat

Semat is a web board for a group's shared links, built because a busy chat scrolls its best finds
away. Anyone in the group posts a link with a short description, a GitHub repository or something
already live, and semat keeps it in one place with a place for feedback underneath. Nothing
appears on the board until someone approves it, so shop links and spam never land, and the entries
can be read as one list, with each entry's category beside its date, or by who posted them. The chat stays the conversation; semat is
the record that does not get buried.

The board: <https://vanipy.com/semat/>, published by GitHub Pages from every push to `main`
(`.github/workflows/pages.yml`). The address is the custom domain the account's Pages site already
carries, so no per-repository setting is involved.

## Post a link

An entry is a pull request that adds one file to `data/entries/`. The review is the approval, so
what lands has been read by a person, and a sales link or a post with nothing behind it gets
closed instead of merged.

The file, the fields and the four categories are also on the site at
[vanipy.com/semat/g/](https://vanipy.com/semat/g/), with a prompt you can copy for an assistant.
The same rules are in [AGENTS.md](AGENTS.md), which is what to point an assistant at. Working with
an assistant changes who types the file, not what the file has to be: one link is one entry, the
file name is the slug, the category is a judgement the pull request agrees, and there is no date to
fill in because the commit that adds the file is the date.

If you would rather write the file yourself:

1. Press **Add an entry** on the board, or open `data/entries/<slug>.json` yourself. The button
   opens GitHub's new-file page with `data/entry-template.json` already in the box, so the shape is
   there and the only work is the fields. The slug is the file name in lowercase letters, digits
   and dashes.
2. Fill in the link, a title, one or two sentences on what it is, the category and your handle.
   `pinned` is only for the entry that matters most this week. There is no date to fill in: the
   board dates an entry from the commit that added its file, so a later edit does not move it.
   The category line carries a note naming the other categories; the loader reads past a trailing
   `//` note on a line before parsing, so the file still loads, and a `//` inside a value is text
   and is left alone. A handle has to look like a GitHub one: letters, digits and single hyphens,
   not at either end, 39 characters at most.
3. Open the pull request. `npm run check` runs on it: the entry has to pass the rules in
   `tools/lib/board.js` before the board will build.

```json
{
  "url": "https://example.org/something",
  "title": "Something worth a look",
  "description": "What it is, and why someone here would open it.",
  "category": "tools",
  "uploader": "eka",
  "added": "2026-12-30"
}
```

The card's thumbnail and icon are the linked page's own. They are read from that page once, when the
entry lands, and they are never copied into this repository: the card loads them from the addresses
the page gives for them. An entry whose page gives neither is the plain card.

A person needs no file of their own to post: an entry that names a handle with no profile appears
under that handle. `data/people/` adds a real name, a sentence and links, and the board shows every
entry on that person's page.

## How the board is built

`data/` is the whole board, and `tools/build_site.js` turns it into `_site/`: one page for the
board, one per category, one per person, and one per entry. There is no framework and no runtime
dependency; the pages are plain HTML, one stylesheet and a few small scripts.

- `data/entries/` one JSON file per entry, the file name is the entry's slug.
- `data/people/` one JSON file per person, the file name is their handle.
- `data/categories.json` the categories, in the order the board shows them.
- `data/merges.json` the entries that are the same thing, one record per pair. Absent on a board that has never merged anything.

The board is one list: pinned entries first, then newest first, with no section per category. A row is
the title with its site beside it, one line of description, then the person, the date, the category
and the way into the entry's own page. A description longer than one line carries a caret that opens
it in place: the row holds a `details` whose `summary` is the text itself, so the board needs no
script for it and the sentence is written once. The caret is there only on a description of more
than 48 characters, which is about what one line holds at the narrowest width the board is read at;
a shorter description is a plain line, because a caret over text that already fits opens nothing.

- `data/entry-template.json` the skeleton the **Add an entry** button puts in GitHub's editor, and
  the file the tests check stays valid once its placeholders are replaced.

## Merging two entries

Two entries can be about the same thing: a project and its live site, or the same link posted twice
from two addresses. A merge says so without touching either entry.

A merge is one record in `data/merges.json`, added by a pull request like an entry:

```json
[
  {
    "id": "cetakan-and-site",
    "a": "cetakan",
    "b": "cetakan-site",
    "by": "irvan",
    "date": "2026-12-31"
  }
]
```

What a merge changes: a list shows one row for the newest of the two entries it holds, and that row
says `+1 more` and links to the page that lists the other. What it does not change: the entries
themselves. Each keeps its file, its page at `e/<slug>/`, its address and its count, so a merge
cannot break a link someone already shared. Two records that share an entry join three entries into
one row.

What an unmerge changes: nothing has to be restored, because nothing was overwritten. Set
`"status": "archived"` on the record and the two entries are two rows again. The record stays in
the file so the reason for the merge stays readable, and deleting it outright is the same change
with less history.

The numbers stay honest: the count of links is the number of entry files, a merged row says how many
it stands for, and a category page lists what is filed under it. A merge across two categories is one
row on the board and a row on each of the two category pages, each counting the other.

## Comments

Each entry page has a comment box, and the comments are [utterances](https://utteranc.es): the
script comes from utteranc.es and its own OAuth service turns a signed-in commenter into an issue
in this repository, labelled `feedback`. A commenter needs a GitHub account; there is no anonymous
comment box.

The whole comment piece is `site/assets/feedback.js`. Swapping it for giscus, or turning comments
off, is a change to that one file.

## The counter

GoatCounter counts two things per entry: the visit to the entry's page, and the click on its link.
Both numbers sit on the entry page and both are read back from GoatCounter's public counter route,
so a reader sees what other people did without needing an account anywhere.

Setup, once:

1. The site exists at `vanipy.goatcounter.com`, and its code is `vanipy`, set in `CONFIG.code` in
   `site/assets/counts.js`. Done.
2. **Allow adding visitor counts on your website**, in that site's settings, is the one step left,
   and it is the owner's to switch. Until it is on, the counter route answers 403, both reads fail,
   and the line stays hidden: nothing is shown rather than a zero nobody measured.

What the numbers are not: GoatCounter caches counts for about four hours, so the figure on the page
is the last update rather than a minute ago; and a click is sent as the browser leaves the page, so
one is occasionally lost. The page shows the two numbers and nothing about either, so this is the
only place the caveat is written.

The visit is counted on the entry's own path (`/e/<slug>/`) rather than on the address the board is
served from, so an entry counts the same at vanipy.com/semat/ and at irvan-putra.github.io/semat/.
`site/assets/counts.js` is the only file that knows any of this, and the click is a
`data-goatcounter-click` on the link itself.

## Checks

`npm run check` runs all of them, in this order, and CI runs the same list:

| Check      | What it holds                                                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lint`     | ESLint over the build scripts and the page scripts                                                                                                |
| `format`   | Prettier, no exceptions                                                                                                                           |
| `markdown` | markdownlint over every Markdown file (no line-length limit)                                                                                      |
| `css`      | stylelint over the stylesheet                                                                                                                     |
| `yaml`     | yamllint and actionlint over the workflows                                                                                                        |
| `entries`  | every data file: fields, https links, a real date, a known category and person, no link twice; and every merge names two entries that exist, once |
| `build`    | the site is built from the data, and a board with a problem is not built at all                                                                   |
| `html`     | html-validate over the built pages                                                                                                                |
| `links`    | every local link in the built pages resolves; a run that checked nothing fails. External links are never fetched, on a push or anywhere else      |
| `coverage` | the build, the checks and the two page scripts at 100% of lines, branches and functions                                                           |

Nothing here installs a hook that changes what a commit is: the identity guard is `ci/push.sh`,
which refuses to publish a commit that carries an address neither `MAINTAINERS` nor `CONTRIBUTORS`
names.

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
