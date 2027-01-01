# semat

Semat is a web board for a group's shared links, built because a busy chat scrolls its best finds
away. Anyone in the group adds a link in one box, semat keeps it in one place with a place for
feedback underneath, and nothing lands on the board until someone approves it. The chat stays the
conversation; semat is the record that does not get buried.

The board: <https://vanipy.com/semat/>, published by GitHub Pages from every push to `main`.

## Adding a link

Paste the link into one box at [vanipy.com/semat/add](https://vanipy.com/semat/add/) and pick one of
the four categories. That is the whole submission: a workflow reads the page, writes the entry and
opens a pull request with your GitHub handle on it, and the review of that pull request is the
approval. Writing the file by hand is the short alternative for anything the form cannot say.
[CONTRIBUTING.md](CONTRIBUTING.md) walks through both.

## What an entry must contain

A link, what the thing is, which of the four categories it belongs to, and who added it, in
`data/entries/`. There is no date to write, because the commit that adds the file is the date. The
shape, the fields and the categories are on the guide at
[vanipy.com/semat/guide](https://vanipy.com/semat/guide/), and [AGENTS.md](AGENTS.md) is the same
rules written for an assistant to read directly.

## Running the checks

`npm run check` runs every check, in the order `package.json` lists: the linters, the entry rules,
the build, the local links and the coverage gate. CI runs the same list on every push and every pull
request, and a board with a problem in it is not built at all.

## Before your first pull request

[CONTRIBUTING.md](CONTRIBUTING.md) has the rules a change here follows. `ci/push.sh` refuses to
publish a commit whose address is neither the maintainer's nor one recorded in
[CONTRIBUTORS](CONTRIBUTORS), so add yourself there before you push. The code is under the
[MIT licence](LICENSE), and [AI-DECLARATION.md](AI-DECLARATION.md) says what the AI assistance on
this repository means.
