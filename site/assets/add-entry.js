// The Add an entry button's file name, made fresh in the browser each time somebody presses it.
// Every contributor pressing the button would otherwise open the same path, and the second entry
// would either conflict with the first or replace it. A name fixed when the page was built is the
// same problem one step later, so the name is made here, when the page loads and again on every
// press: the day it was started, and four random characters.
//
// Four random characters rather than a model, which is where Irvan first reached: "rather than
// refuse, let's throw a very tiny model inside the build to loop the name until it is no more
// duplicate, then commit it". The job is only to not collide, and 36^4 names against a directory
// of a few hundred entries does that with no download, no key and no wait. The rare collision is
// not a refusal either: the repair after the merge gives the entry that lost its file a name of
// its own, so the cost is a rename rather than a lost entry.
//
// The pull request template says the name may be changed to something readable, and that changing
// it is optional. Two entries pointing at the same link are both kept, and the check on the pull
// request names the pair without failing it.
(function (global) {
  "use strict";

  var ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
  var TAIL = 4;

  /**
   * A file name for one entry: "entry-2026-12-30-7k2m.json". Lowercase letters, digits and dashes
   * before the extension, so it is a slug the build accepts and the loader picks it up.
   * @param {Date} now
   * @param {() => number} random
   */
  function nameFor(now, random) {
    var tail = "";
    for (var index = 0; index < TAIL; index += 1) {
      tail += ALPHABET.charAt(Math.floor(random() * ALPHABET.length));
    }
    return "entry-" + now.toISOString().slice(0, 10) + "-" + tail + ".json";
  }

  /**
   * The same link, with a different file name in it.
   * @param {string} href
   * @param {string} name
   */
  function hrefFor(href, name) {
    var url = new URL(href);
    url.searchParams.set("filename", name);
    return url.toString();
  }

  /**
   * Names the button's link now, and names it again on every press.
   * Returns the name it set, or null when the page has no button.
   * @param {Document} doc
   * @param {Date} now
   * @param {() => number} random
   */
  function start(doc, now, random) {
    var link = doc.querySelector("[data-add-entry]");
    if (!link) return null;
    var name = nameFor(now, random);
    link.setAttribute("href", hrefFor(link.getAttribute("href"), name));
    link.addEventListener("click", function () {
      link.setAttribute(
        "href",
        hrefFor(link.getAttribute("href"), nameFor(now, random)),
      );
    });
    return name;
  }

  global.sematAddEntry = { hrefFor: hrefFor, nameFor: nameFor, start: start };
  if (global.document) start(global.document, new Date(), Math.random);
})(globalThis);
