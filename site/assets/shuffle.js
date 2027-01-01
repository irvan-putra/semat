// The board's order. Irvan asked on 1 January 2027 for the home page to list its links in a random
// order rather than always newest first: the board is a shelf people browse, and the same twelve
// rows in the same order every visit make the bottom of it unreachable.
//
// It is shuffled once per visit, in the browser, as the page loads. Nothing reshuffles after that,
// so a page someone is reading stays where it is: no timer, no scroll handler, no redraw.
//
// Two things the shuffle does not touch. A pinned entry keeps the top of the list, because a pin is
// a decision about the board rather than a date, and the rows inside each group are shuffled among
// themselves. And the order the HTML ships with is still newest first, so a reader without scripts,
// and anything that reads the page rather than rendering it, still gets a sensible list.
(function () {
  "use strict";

  /**
   * A copy of the list in a random order: Fisher and Yates's swaps, with the random source handed
   * in so a test can ask for a known answer.
   * @param {any[]} items
   * @param {() => number} random
   */
  function shuffled(items, random) {
    var out = items.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(random() * (i + 1));
      var swap = out[i];
      out[i] = out[j];
      out[j] = swap;
    }
    return out;
  }

  /** Whether one row carries the pin marker. */
  function isPinned(row) {
    if (typeof row.querySelector === "function") {
      return row.querySelector(".pin") !== null;
    }
    return String(row.innerHTML).indexOf('class="pin"') !== -1;
  }

  /**
   * The rows in the order they are drawn: the pinned ones first, each group shuffled among itself.
   * @param {any[]} rows
   * @param {() => number} random
   */
  function order(rows, random) {
    var pinned = [];
    var rest = [];
    rows.forEach(function (row) {
      (isPinned(row) ? pinned : rest).push(row);
    });
    return shuffled(pinned, random).concat(shuffled(rest, random));
  }

  /**
   * The lists on this page that are drawn in a random order: the board's own list, and any list
   * marked data-shuffle. One implementation for both, so the home page and the people page cannot
   * drift apart (Irvan, 1 January 2027: the people page shuffles the same way the home page does).
   * @param {Document} doc
   */
  function lists(doc) {
    var found = [];
    var wrap = doc.getElementById("entries");
    if (wrap) {
      // The board is a <ul> inside the wrapper, so the rows are the list's children rather than
      // the wrapper's: shuffling the wrapper would move the one list it holds and nothing else.
      found.push(wrap.querySelector("ul") || wrap);
    }
    var marked = doc.querySelectorAll
      ? doc.querySelectorAll("[data-shuffle]")
      : [];
    Array.prototype.forEach.call(marked, function (list) {
      if (found.indexOf(list) === -1) found.push(list);
    });
    return found;
  }

  /**
   * Put each of those lists in that order, once. A page with none of them is every other page on
   * the site.
   * @param {Document} doc
   * @param {() => number} random
   */
  function start(doc, random) {
    lists(doc).forEach(function (list) {
      var rows = Array.prototype.slice.call(list.children);
      order(rows, random).forEach(function (row) {
        list.appendChild(row);
      });
    });
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      lists: lists,
      order: order,
      shuffled: shuffled,
      start: start,
    };
  }
  if (typeof document !== "undefined" && document !== null) {
    start(document, Math.random);
  }
})();
