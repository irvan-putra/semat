# semat: guide for AI agents

This is the repository [irvan-putra/semat](https://github.com/irvan-putra/semat): a small static
board of links the Build Club Jakarta group shares. GitHub Pages serves it from `main` at
[vanipy.com/semat](https://vanipy.com/semat/). The build reads `data/` and writes plain HTML; there
is no framework and no runtime service.

The same rules, with a prompt you can copy, are on the site at
[vanipy.com/semat/guide](https://vanipy.com/semat/guide/).

## Who can change it

You most likely cannot, and that is fine: reading the board needs no access at all.

- Write access is Irvan's alone. Nothing here invites you to push to `main`; a change pushed
  straight to `main` is not an accepted change.
- The route that works: fork the repository, make the change on a branch in your fork, and open a
  pull request against `main` with a line on what you changed and what you checked.
- If you cannot fork or open a pull request, ask Irvan for access, or send him the change to apply.
  Do not publish a parallel copy of the board.
- A pull request is accepted when it changes data rather than layout unless the change was asked
  for, leaves the checks passing, and keeps the entry honest: a real link, a description that says
  what the thing is rather than what it promises, and a category that a person would agree with.

## How a link arrives

A person adds one at <https://vanipy.com/semat/add/>: one box for the link, one of the
categories, and nothing else. That page sends them to GitHub's own new-issue screen with the link,
the title and the category already in it, and `.github/workflows/submit.yml` reads the page once,
writes `data/entries/<slug>.json` complete and opens the pull request with their handle on it. The
title it fills is the link itself, and the workflow replaces it with the page's title; an issue
whose title is still the form's `[link]` did not come through that page, and the workflow answers it
and writes nothing.

Writing the file by hand is still the path for anything the form cannot say, and it is the shape
below. The repair pass fills a hand-written entry's title, description, image and icon from the
page once, when it lands.

## Files

- `data/entries/<slug>.json`: one file per link. This is the only place a link goes.
- `data/entries.json` is not a thing: the board is the directory.
- `data/categories.json`: the categories, their names and what each one means. It is the only
  place the list is written; everything else that names a category or counts them is generated from
  it, and `npm run categories` fails when something writes the list out by hand again.
- `data/people/<handle>.json`: a person, when the handle needs a name or a link. A person file
  holds `name` and any of `github`, `linkedin`, `bio` and `links`. Neither profile is required: the
  page lists whichever of the two the file names, and neither until someone writes one.
- `data/entry-template.json`: the skeleton the **Add an entry** button puts in GitHub's editor.
- `data/merges.json`: which entries were merged into which, when a link arrived twice.
- `site/`, `tools/`: the build. Change these only when the change was asked for.

## An entry

One link is one file, and the file name is the slug: lowercase letters, digits and dashes. If a file
already names the same link, edit that file rather than adding a second one. Two files naming one
link are refused by the checks, and the repair after a merge gives the loser a name of its own
rather than dropping it.

```json
{
  "url": "https://example.org/something",
  "title": "Something worth a look",
  "description": "What it is, and why someone here would open it.",
  "category": "tools",
  "uploader": "eka"
}
```

- `url`: required. https only, with a host that has a dot.
- `title`: required, 1 to 80 characters.
- `description`: optional, 1 to 400 characters when it is there. What it is, not a slogan. The form
  does not ask for it: the board reads it from the page, and a page with none leaves it out.
- `category`: required, one of `tools`, `reading`, `events`, `community`. A judgement rather than a
  fact: pick one and let the person you are working for agree.
- `uploader`: required. A GitHub handle: letters, digits and single hyphens, not at either end, 39
  characters at most.
- `image`, `favicon`: optional, https addresses. The build draws a thumbnail from `image`.
- `fetched`: optional, `YYYY-MM-DD`, the day the page was last read.
- There is no `added` field. The board dates an entry from the commit that added its file, so a
  later edit does not move the date, and a typed date is ignored. Do not invent one.

Unknown fields are refused by name, so leave the file to the fields above.

## The categories

The list below is generated from `data/categories.json` by `npm run categories --write`, and
`npm run categories` fails when it is out of date. Do not edit it here.

<!-- categories:start -->

- `tools`: apps, libraries, services.
- `games`: toys, demos, simulators.
- `reading`: articles, papers, write-ups.
- `watching`: videos, talks, podcasts.
- `events`: meetups, talks, showcases.
- `community`: groups, fellows, strangers.

<!-- categories:end -->

## Rules

- Public links only. Nothing behind a login, nothing private, nothing that needs an account to
  judge.
- The description says what the thing is. Do not describe what it will do for the reader, and do not
  add a claim the page does not make.
- Keep the link as it was given. Do not shorten it, add tracking parameters, or swap it for a
  canonical one you inferred.
- Check the board's own pages after a change: `npm run build` then `npm run links` catches a broken
  internal link, and `npm run entries` catches a bad entry before the pull request does.
