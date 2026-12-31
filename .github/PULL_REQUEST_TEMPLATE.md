# What this adds

One link, one file. Say in a line what it is if the title does not.

A link submitted through the form at <https://vanipy.com/semat/add/> arrives as a pull request
`.github/workflows/submit.yml` writes, so this template is for a file you wrote by hand.

## An entry

- [ ] The file is in `data/entries/`. The button gives it a name of its own, like `entry-2026-12-30-7k2m.json`, so two people never land on the same path. You may rename it to something readable, such as `some-link.json`; renaming is optional, and the name only has to be lowercase letters, digits and dashes.
- [ ] `url` is an https address that opens without an account.
- [ ] `title` is a few words. `description` is one or two sentences on what it is, and it is optional: the board reads it from the page, and a page with none leaves it out.
- [ ] `category` is one of the categories in `data/categories.json`.
- [ ] `uploader` is your GitHub handle, so the entry shows on your page.
- [ ] Nothing to add for the card's picture and icon: they are read from the page the entry links to, and an entry whose page gives neither keeps its plain card.

The check on this pull request names the file and the field for anything that is wrong, so read its output rather than guessing.

## What gets an entry closed

- A shop, referral or affiliate link, or anything whose point is to sell something.
- A page nobody can open without an account.
- A duplicate: the same link is already on the board. Both entries stay, and the repair names the pair for a maintainer to look at, so the second one needs a reason to be here.

## A profile, if you want one

Your handle is enough for the entry to work. `data/people/<handle>.json` adds your name, a sentence about you, and links to your own pages; it is worth adding once you have posted more than one thing.
